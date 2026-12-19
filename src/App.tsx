import { useEffect, useState } from 'react';
import { CalendarDays, Map, Clapperboard, Plus, RotateCcw, Pencil } from 'lucide-react';
import type {
  AppState,
  CS2MapId,
  DemoNote,
  MapStatus,
  MatchItem,
  RosterPlayer,
  RsvpStatus,
  TabId,
  UserMode,
} from './types';
import { loadAppState, saveAppState } from './lib/storage';
import {
  getTelegramUserName,
  hapticLight,
  hapticSelect,
  hapticSuccess,
  initTelegramWebApp,
} from './lib/telegram';
import { MatchesView } from './components/MatchesView';
import { MapsView } from './components/MapsView';
import { DemosView } from './components/DemosView';
import { ProfileModal } from './components/ProfileModal';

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
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<TabId>('matches');
  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    () => state.matches[0]?.id ?? 'm-1'
  );
  const [isAddMatchOpen, setIsAddMatchOpen] = useState(false);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  // Initialize Telegram WebApp SDK & dynamic viewport height
  useEffect(() => {
    const cleanup = initTelegramWebApp();
    const detectedName = getTelegramUserName();
    if (detectedName) {
      setState((prev) => {
        const current = prev.mainRoster.find((p) => p.id === prev.activePlayerId);
        // Only apply Telegram username automatically when still using default seed nick
        if (current && current.nick === 'miraX') {
          return {
            ...prev,
            mainRoster: prev.mainRoster.map((p) =>
              p.id === prev.activePlayerId ? { ...p, nick: detectedName } : p
            ),
          };
        }
        return prev;
      });
    }
    return cleanup;
  }, []);

  // Persist every state change in localStorage
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const activePlayer =
    state.mainRoster.find((p) => p.id === state.activePlayerId) ??
    state.benchRoster.find((p) => p.id === state.activePlayerId) ??
    state.mainRoster[0];

  const handleTabChange = (tab: TabId) => {
    if (tab !== activeTab) {
      hapticSelect();
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleChangeUserMode = (mode: UserMode) => {
    hapticSelect();
    setState((prev) => ({ ...prev, userMode: mode }));
  };

  const handleSaveProfile = (nick: string, role: string) => {
    hapticSuccess();
    setState((prev) => ({
      ...prev,
      mainRoster: prev.mainRoster.map((p) =>
        p.id === prev.activePlayerId ? { ...p, nick, role } : p
      ),
      benchRoster: prev.benchRoster.map((p) =>
        p.id === prev.activePlayerId ? { ...p, nick, role } : p
      ),
    }));
    showToast(`Профиль обновлён: ${nick}`);
  };

  const handleSetPlayerRsvp = (
    matchId: string,
    playerId: string,
    status: RsvpStatus
  ) => {
    hapticLight();
    setState((prev) => ({
      ...prev,
      matches: prev.matches.map((match) =>
        match.id === matchId
          ? {
              ...match,
              responses: {
                ...match.responses,
                [playerId]: status,
              },
            }
          : match
      ),
    }));
  };

  const handleCyclePlayerRsvp = (matchId: string, playerId: string) => {
    hapticSelect();
    setState((prev) => ({
      ...prev,
      matches: prev.matches.map((match) => {
        if (match.id !== matchId) return match;
        const current = match.responses[playerId] ?? 'pending';
        return {
          ...match,
          responses: {
            ...match.responses,
            [playerId]: RSVP_CYCLE[current],
          },
        };
      }),
    }));
  };

  const handleAddMatch = (data: Omit<MatchItem, 'id' | 'responses'>) => {
    hapticSuccess();
    const newId = `m-${Date.now()}`;
    const defaultResponses: Record<string, RsvpStatus> = {};
    [...state.mainRoster, ...state.benchRoster].forEach((player) => {
      defaultResponses[player.id] =
        player.id === state.activePlayerId ? 'ready' : 'pending';
    });

    const newMatch: MatchItem = {
      ...data,
      id: newId,
      responses: defaultResponses,
    };

    setState((prev) => ({
      ...prev,
      matches: [newMatch, ...prev.matches],
    }));
    setSelectedMatchId(newId);
    showToast(`Добавлен матч: ${data.opponent}`);
  };

  const handleDeleteMatch = (matchId: string) => {
    hapticLight();
    setState((prev) => {
      const remaining = prev.matches.filter((m) => m.id !== matchId);
      if (selectedMatchId === matchId && remaining.length > 0) {
        setSelectedMatchId(remaining[0].id);
      }
      return {
        ...prev,
        matches: remaining,
      };
    });
  };

  const handleAddBenchPlayer = (nick: string, role: string) => {
    hapticSuccess();
    const newPlayer: RosterPlayer = {
      id: `b-${Date.now()}`,
      nick,
      role,
    };
    setState((prev) => ({
      ...prev,
      benchRoster: [...prev.benchRoster, newPlayer],
      matches: prev.matches.map((m) => ({
        ...m,
        responses: {
          ...m.responses,
          [newPlayer.id]: 'pending',
        },
      })),
    }));
    showToast(`Добавлен запасной: ${nick}`);
  };

  const handleRemoveBenchPlayer = (playerId: string) => {
    hapticLight();
    setState((prev) => ({
      ...prev,
      benchRoster: prev.benchRoster.filter((p) => p.id !== playerId),
      activePlayerId:
        prev.activePlayerId === playerId ? prev.mainRoster[0].id : prev.activePlayerId,
    }));
  };

  const handleSwapPlayers = (mainPlayerId: string, benchPlayerId: string) => {
    hapticSuccess();
    const mainIdx = state.mainRoster.findIndex((p) => p.id === mainPlayerId);
    const benchIdx = state.benchRoster.findIndex((p) => p.id === benchPlayerId);
    if (mainIdx === -1 || benchIdx === -1) return;

    const outgoing = state.mainRoster[mainIdx];
    const incoming = state.benchRoster[benchIdx];

    setState((prev) => {
      const nextMain = [...prev.mainRoster];
      const nextBench = [...prev.benchRoster];
      nextMain[mainIdx] = incoming;
      nextBench[benchIdx] = outgoing;
      return {
        ...prev,
        mainRoster: nextMain,
        benchRoster: nextBench,
      };
    });

    showToast(`Замена: ${outgoing.nick} → ${incoming.nick}`);
  };

  const handleCycleMapStatus = (mapId: CS2MapId) => {
    hapticSelect();
    setState((prev) => ({
      ...prev,
      maps: prev.maps.map((item) =>
        item.id === mapId
          ? { ...item, status: MAP_CYCLE[item.status] }
          : item
      ),
    }));
  };

  const handleResetPool = () => {
    hapticLight();
    setState((prev) => ({
      ...prev,
      maps: prev.maps.map((item) => ({ ...item, status: 'none' })),
    }));
    showToast('Статусы карт сброшены');
  };

  const handleSaveDemo = (
    payload: Omit<DemoNote, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    hapticSuccess();
    if (existingId) {
      setState((prev) => ({
        ...prev,
        demos: prev.demos.map((demo) =>
          demo.id === existingId ? { ...demo, ...payload } : demo
        ),
      }));
      showToast('Заметка обновлена');
      return;
    }

    const now = new Date();
    const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;

    const newDemo: DemoNote = {
      ...payload,
      id: `d-${Date.now()}`,
      createdAt: todayISO,
    };

    setState((prev) => ({
      ...prev,
      demos: [newDemo, ...prev.demos],
    }));
    showToast('Заметка сохранена');
  };

  const handleDeleteDemo = (id: string) => {
    hapticLight();
    setState((prev) => ({
      ...prev,
      demos: prev.demos.filter((item) => item.id !== id),
    }));
  };

  return (
    <div className="app-shell bg-[#111214] text-[#F5F6F7] flex flex-col">
      {/* Solid opaque Top Bar */}
      <header className="sticky top-0 z-30 bg-[#111214] border-b border-[#292D34] pt-safe">
        <div className="max-w-6xl mx-auto px-4 lg:px-6 h-12 lg:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Wordmark */}
          <button
            type="button"
            onClick={() => handleTabChange('matches')}
            className="font-display text-2xl lg:text-[26px] font-bold tracking-tight text-[#F5F6F7] leading-none whitespace-nowrap shrink-0 cursor-pointer flex items-center"
          >
            x-fight
          </button>

          {/* Zone 2 (desktop): single-line nav links */}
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
              className="lg:hidden inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-[4px] border border-[#292D34] bg-[#181A1E] text-xs font-mono-tabular text-[#F5F6F7] hover:border-[#B4FF39]/60 cursor-pointer max-w-[160px]"
            >
              <span className="truncate">{activePlayer.nick}</span>
              <Pencil className="w-3 h-3 text-[#B4FF39] shrink-0" />
            </button>

            {activeTab === 'matches' && (
              <button
                type="button"
                onClick={() => setIsAddMatchOpen(true)}
                className="hidden lg:inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[4px] bg-[#B4FF39] hover:bg-[#C5FF63] text-[#111214] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить матч
              </button>
            )}

            {activeTab === 'maps' && (
              <button
                type="button"
                onClick={handleResetPool}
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
          </div>
        </div>
      </header>

      {/* Main Content with generous bottom padding so opaque Tab Bar never covers content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-6 pt-5 lg:pt-8 pb-28 lg:pb-12">
        {activeTab === 'matches' && (
          <MatchesView
            matches={state.matches}
            selectedMatchId={selectedMatchId}
            onSelectMatch={(id) => {
              hapticSelect();
              setSelectedMatchId(id);
            }}
            mainRoster={state.mainRoster}
            benchRoster={state.benchRoster}
            activePlayerId={activePlayer.id}
            activePlayerDisplayName={activePlayer.nick}
            userMode={state.userMode}
            onChangeUserMode={handleChangeUserMode}
            managerName={state.managerName}
            onOpenProfile={() => setIsProfileOpen(true)}
            onSetPlayerRsvp={handleSetPlayerRsvp}
            onCyclePlayerRsvp={handleCyclePlayerRsvp}
            onAddMatch={handleAddMatch}
            onDeleteMatch={handleDeleteMatch}
            onAddBenchPlayer={handleAddBenchPlayer}
            onRemoveBenchPlayer={handleRemoveBenchPlayer}
            onSwapPlayers={handleSwapPlayers}
            isAddModalOpen={isAddMatchOpen}
            onCloseAddModal={() => setIsAddMatchOpen(false)}
            onOpenAddModal={() => setIsAddMatchOpen(true)}
          />
        )}

        {activeTab === 'maps' && (
          <MapsView
            maps={state.maps}
            onCycleMapStatus={handleCycleMapStatus}
            onResetPool={handleResetPool}
          />
        )}

        {activeTab === 'demos' && (
          <DemosView
            demos={state.demos}
            maps={state.maps}
            onSaveDemo={handleSaveDemo}
            onDeleteDemo={handleDeleteDemo}
            isModalOpen={isDemoModalOpen}
            onOpenModal={() => setIsDemoModalOpen(true)}
            onCloseModal={() => setIsDemoModalOpen(false)}
          />
        )}
      </main>

      {/* Lightweight Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-[4px] bg-[#1F2228] border border-[#B4FF39]/60 text-xs font-semibold text-[#F5F6F7] shadow-lg whitespace-nowrap sheet-panel"
        >
          {toastMessage}
        </div>
      )}

      {/* Profile Editor Modal */}
      <ProfileModal
        key={`${activePlayer.id}-${activePlayer.nick}-${activePlayer.role}-${isProfileOpen}`}
        isOpen={isProfileOpen}
        currentNick={activePlayer.nick}
        currentRole={activePlayer.role}
        onSave={handleSaveProfile}
        onClose={() => setIsProfileOpen(false)}
      />

      {/* Fully Opaque Mobile Bottom Tab Bar */}
      <nav
        aria-label="Навигация по разделам"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#16181C] border-t border-[#292D34] pb-safe"
      >
        <div className="grid grid-cols-3 h-16">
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
                    className="absolute top-0 left-5 right-5 h-[2px] bg-[#B4FF39]"
                  />
                )}
                <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.25 : 1.75} />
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
