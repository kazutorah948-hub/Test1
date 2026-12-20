import { useCallback, useEffect, useState } from 'react';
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
  applyPaletteToDocument,
  buildPaletteFromHex,
  DEFAULT_NEUTRAL_PALETTE,
  extractPaletteFromLogo,
} from './lib/colorTheme';
import {
  EXTERNAL_APP_URL,
  getTelegramInitData,
  getTelegramStartParam,
  hapticLight,
  hapticSelect,
  hapticSuccess,
  initTelegramWebApp,
  isTelegramMiniApp,
  openExternalAppUrl,
} from './lib/telegram';
import { ExternalLink } from 'lucide-react';
import { FloatingNav } from './components/FloatingNav';
import { DashboardView } from './components/DashboardView';
import { MatchesView } from './components/MatchesView';
import { MapsView } from './components/MapsView';
import { DemosView } from './components/DemosView';
import { TeamSettingsView, type SettingsSubTab } from './components/TeamSettingsView';
import { OnboardingView } from './components/OnboardingView';
import { ProfileModal } from './components/ProfileModal';
import { FullscreenButton } from './components/FullscreenButton';
import { Button, DashboardSkeleton } from './components/ui';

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

const LAST_TEAM_KEY = 'cs2_tracker_last_team_id';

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

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [activeTeam, setActiveTeam] = useState<TeamDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('profile');
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [userMode, setUserMode] = useState<UserMode>('player');

  const [onboardingOverlay, setOnboardingOverlay] = useState<null | 'create' | 'join'>(null);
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

  // Adaptive team brand palette engine (supports primary, secondary & gradient intensity)
  useEffect(() => {
    let cancelled = false;

    if (!activeTeam) {
      applyPaletteToDocument(DEFAULT_NEUTRAL_PALETTE);
      return;
    }

    const intensity =
      typeof activeTeam.gradientIntensity === 'number'
        ? activeTeam.gradientIntensity
        : 55;
    const secondaryOverride = activeTeam.brandColorSecondary ?? undefined;

    if (activeTeam.brandColor) {
      applyPaletteToDocument(
        buildPaletteFromHex(activeTeam.brandColor, secondaryOverride, intensity)
      );
      return;
    }

    if (!activeTeam.logoUrl) {
      if (secondaryOverride) {
        applyPaletteToDocument(
          buildPaletteFromHex('#DCE4EE', secondaryOverride, intensity)
        );
      } else {
        applyPaletteToDocument(DEFAULT_NEUTRAL_PALETTE);
      }
      return;
    }

    extractPaletteFromLogo(activeTeam.logoUrl).then((extracted) => {
      if (cancelled) return;
      if (extracted) {
        applyPaletteToDocument(
          buildPaletteFromHex(
            extracted.primary,
            secondaryOverride ?? extracted.secondary,
            intensity
          )
        );
      } else if (secondaryOverride) {
        applyPaletteToDocument(
          buildPaletteFromHex('#DCE4EE', secondaryOverride, intensity)
        );
      } else {
        applyPaletteToDocument(DEFAULT_NEUTRAL_PALETTE);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    activeTeam?.id,
    activeTeam?.brandColor,
    activeTeam?.brandColorSecondary,
    activeTeam?.gradientIntensity,
    activeTeam?.logoUrl,
  ]);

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
      document.title = `${team.name} — CS2 Team Hub`;
    },
    []
  );

  const loadSelectedTeam = useCallback(
    async (teamId: string) => {
      const { team } = await api.getTeam(teamId);
      syncTeamState(team);
    },
    [syncTeamState]
  );

  // Initialize Telegram WebApp SDK & authenticate with server
  useEffect(() => {
    const cleanupTg = initTelegramWebApp({
      onFullscreenFailed: () => {
        showToast('Полноэкранный режим недоступен — открыто в развёрнутом виде');
      },
    });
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
    setOnboardingOverlay(null);
    if (activeTeam?.id === teamId) return;
    hapticSelect();
    try {
      await loadSelectedTeam(teamId);
      setActiveTab('dashboard');
      setSettingsSubTab('profile');
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка загрузки команды');
    }
  };

  const handleTabChange = (tab: TabId) => {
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

  // Loading state with clean bento skeleton
  if (loading) {
    return (
      <div className="app-shell bg-[#0A0B0E] text-[#F4F6F9]">
        <DashboardSkeleton />
      </div>
    );
  }

  // Auth error state
  if (authError) {
    return (
      <div className="app-shell bg-[#0A0B0E] text-[#F4F6F9] flex items-center justify-center p-6">
        <div className="max-w-sm w-full surface-card rounded-2xl p-6 space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#F4F6F9]">
            Требуется вход
          </h1>
          <p className="text-sm text-[#A6B0BF] leading-relaxed">{authError}</p>
          <Button
            variant="primary"
            size="lg"
            onClick={() => window.location.reload()}
            className="w-full"
          >
            Повторить
          </Button>
        </div>
      </div>
    );
  }

  // First-time onboarding (user has no teams yet) OR explicit create/join screen
  if (!activeTeam || onboardingOverlay) {
    const inTg = isTelegramMiniApp();
    return (
      <div className="app-shell bg-[#0A0B0E] text-[#F4F6F9] flex flex-col">
        <header className="sticky top-0 z-30 page-px-safe header-safe-top">
          <div className="w-full glass-nav h-12 px-4 rounded-2xl flex items-center justify-between gap-3">
            <span className="font-display text-xl font-bold tracking-tight text-[#F4F6F9] truncate">
              {activeTeam ? activeTeam.name : 'CS2 Team Tracker'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {activeTeam && (
                <button
                  type="button"
                  onClick={() => setOnboardingOverlay(null)}
                  className="text-xs font-semibold text-[#A6B0BF] hover:text-[#F4F6F9] cursor-pointer whitespace-nowrap"
                >
                  К команде
                </button>
              )}
              {inTg ? (
                <button
                  type="button"
                  onClick={() => openExternalAppUrl(EXTERNAL_APP_URL)}
                  title="Открыть в браузере"
                  className="h-9 px-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-xs font-medium text-[#A6B0BF] hover:text-[#F4F6F9] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Открыть в браузере</span>
                </button>
              ) : (
                <a
                  href={EXTERNAL_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Открыть в браузере"
                  className="hidden sm:inline-flex h-9 px-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-xs font-medium text-[#A6B0BF] hover:text-[#F4F6F9] items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>Открыть в браузере</span>
                </a>
              )}
              <FullscreenButton size="compact" onError={showToast} />
            </div>
          </div>
        </header>

        <main className="flex-1 w-full page-px-safe onboarding-main-safe">
          <OnboardingView
            initialMode={onboardingOverlay ?? 'choose'}
            initialInviteCode={pendingInviteCode}
            defaultNick={user?.username || user?.firstName || 'Player'}
            onTeamReady={(team, nextTeams) => {
              hapticSuccess();
              setPendingInviteCode('');
              setOnboardingOverlay(null);
              syncTeamState(team, nextTeams);
              setActiveTab('dashboard');
              showToast(`Активная команда: ${team.name}`);
            }}
            onCancel={activeTeam ? () => setOnboardingOverlay(null) : undefined}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell bg-[#0A0B0E] text-[#F4F6F9] flex flex-col">
      {/* Optional custom team workspace background image (heavily scrimmed for readability) */}
      {activeTeam.backgroundUrl && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <img
            src={activeTeam.backgroundUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-[0.16]"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10,11,14,0.72) 0%, rgba(10,11,14,0.88) 45%, rgba(10,11,14,0.96) 100%)',
            }}
          />
        </div>
      )}

      {/* Subtle ambient background brand wash at top of viewport */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 right-0 h-80 opacity-45 z-0 transition-all duration-700"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% -15%, var(--brand-glow), transparent 72%)',
        }}
      />

      {/* Floating Glass Navigation (Desktop + Mobile) */}
      <FloatingNav
        activeTeam={activeTeam}
        teams={teams}
        activeTab={activeTab}
        activeNick={myMember?.nick ?? user?.firstName ?? 'Игрок'}
        onTabChange={handleTabChange}
        onSelectTeam={handleSelectTeam}
        onOpenCreateTeam={() => setOnboardingOverlay('create')}
        onOpenJoinTeam={() => setOnboardingOverlay('join')}
        onOpenProfile={() => setIsProfileOpen(true)}
        onToast={showToast}
      />

      {/* Main Content — full available viewport width with safe-area padding */}
      <main className="relative z-10 flex-1 w-full page-px-safe main-safe-pad">
        <div key={`${activeTeam.id}-${activeTab}`} className="view-enter">
          {activeTab === 'dashboard' && (
            <DashboardView
              team={activeTeam}
              canManage={canManageMatches}
              isManager={activeTeam.myRole === 'manager'}
              onSetRsvp={async (matchId, playerId, status) => {
                hapticLight();
                try {
                  const res = await api.setRsvp(activeTeam.id, matchId, playerId, status);
                  syncTeamState(res.team, res.teams);
                } catch (err) {
                  handleActionError(err, 'Не удалось сохранить ответ');
                }
              }}
              onSaveDashboardLayout={async (layout) => {
                try {
                  const res = await api.saveDashboardLayout(activeTeam.id, layout);
                  syncTeamState(res.team);
                  showToast('Макет штаба сохранён');
                } catch (err) {
                  handleActionError(err, 'Не удалось сохранить макет');
                  throw err;
                }
              }}
              onToggleTaskStatus={async (taskId, nextStatus) => {
                hapticLight();
                try {
                  const res = await api.updateTask(activeTeam.id, taskId, {
                    status: nextStatus,
                  });
                  syncTeamState(res.team);
                } catch (err) {
                  handleActionError(err, 'Не удалось обновить статус задачи');
                }
              }}
              onOpenMatchDetails={(matchId) => {
                hapticSelect();
                setSelectedMatchId(matchId);
                setActiveTab('matches');
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              onOpenAddMatch={() => {
                setActiveTab('matches');
                setIsAddMatchOpen(true);
              }}
              onOpenSettings={(subTab) => {
                setSettingsSubTab(subTab ?? 'profile');
                handleTabChange('settings');
              }}
              onOpenMatches={() => handleTabChange('matches')}
              onOpenMaps={() => handleTabChange('maps')}
            />
          )}

          {activeTab === 'matches' && (
            <MatchesView
              teamName={activeTeam.name}
              teamTag={activeTeam.tag}
              teamLogoUrl={activeTeam.logoUrl}
              canManageMatches={canManageMatches}
              matches={activeTeam.matches}
              maps={activeTeam.maps}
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
              onUpdateMatch={async (matchId, data) => {
                try {
                  hapticSuccess();
                  const res = await api.updateMatch(activeTeam.id, matchId, data);
                  syncTeamState(res.team, res.teams);
                  showToast('Результат матча сохранён');
                } catch (err) {
                  handleActionError(err, 'Не удалось обновить матч');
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
              matches={activeTeam.matches}
              canManage={canManageMatches}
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
              onUpdateMapNote={async (mapId: CS2MapId, note: string) => {
                hapticSuccess();
                try {
                  const res = await api.updateMap(activeTeam.id, mapId, { note });
                  syncTeamState(res.team);
                  showToast('Тактическая заметка сохранена');
                } catch (err) {
                  handleActionError(err, 'Не удалось сохранить заметку по карте');
                  throw err;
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
              onTogglePin={async (demo) => {
                hapticLight();
                try {
                  const res = await api.updateDemo(activeTeam.id, demo.id, {
                    pinned: !demo.pinned,
                  });
                  syncTeamState(res.team);
                } catch (err) {
                  handleActionError(err, 'Не удалось закрепить запись');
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
              initialSubTab={settingsSubTab}
              onTeamUpdated={syncTeamState}
              onOpenCreateTeam={() => setOnboardingOverlay('create')}
              onOpenJoinTeam={() => setOnboardingOverlay('join')}
              onToast={showToast}
            />
          )}
        </div>
      </main>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl glass-nav brand-border border text-xs font-semibold text-[#F4F6F9] shadow-2xl max-w-[90vw] truncate sheet-panel"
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
    </div>
  );
}
