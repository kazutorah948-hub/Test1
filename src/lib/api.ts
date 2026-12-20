import type {
  AppConfig,
  CS2MapId,
  DashboardWidgetConfig,
  DemoNote,
  LeetifyPlayerDetail,
  MapStatus,
  MatchItem,
  RsvpStatus,
  TaskCategory,
  TaskStatus,
  TeamDetail,
  TeamLeetifyResponse,
  TeamRole,
  TeamStats,
  TeamSummary,
  UserProfile,
} from '../types';

// Keep auth session token strictly in memory (never localStorage)
let sessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  sessionToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      typeof payload?.error === 'string'
        ? payload.error
        : `Ошибка сервера (${response.status})`,
      response.status
    );
  }
  return payload as T;
}

export const api = {
  getConfig: () => request<AppConfig>('/api/config'),

  authTelegram: async (initData: string) => {
    const res = await request<{
      token: string;
      user: UserProfile;
      startParam: string | null;
      teams: TeamSummary[];
    }>('/api/auth/telegram', {
      method: 'POST',
      body: JSON.stringify({ initData }),
    });
    setSessionToken(res.token);
    return res;
  },

  authPreview: async (displayName?: string) => {
    const res = await request<{
      token: string;
      user: UserProfile;
      teams: TeamSummary[];
    }>('/api/auth/preview', {
      method: 'POST',
      body: JSON.stringify({ displayName }),
    });
    setSessionToken(res.token);
    return res;
  },

  getMe: () => request<{ user: UserProfile; teams: TeamSummary[] }>('/api/me'),

  listTeams: () => request<{ teams: TeamSummary[] }>('/api/teams'),

  getInvitePreview: (code: string) =>
    request<{
      teamId: string;
      name: string;
      tag: string;
      logoUrl: string | null;
      memberCount: number;
    }>(`/api/invites/${encodeURIComponent(code)}`),

  createTeam: (data: {
    name: string;
    tag: string;
    logoUrl?: string | null;
    brandColor?: string | null;
    creatorNick?: string;
    creatorGameRole?: string;
  }) =>
    request<{ team: TeamDetail; teams: TeamSummary[] }>('/api/teams', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  joinTeam: (data: { inviteCode: string; nick?: string; gameRole?: string }) =>
    request<{ team: TeamDetail; teams: TeamSummary[] }>('/api/teams/join', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getTeam: (teamId: string) =>
    request<{ team: TeamDetail }>(`/api/teams/${encodeURIComponent(teamId)}`),

  updateTeam: (
    teamId: string,
    data: Partial<{
      name: string;
      tag: string;
      logoUrl: string | null;
      brandColor: string | null;
      brandColorSecondary: string | null;
      bannerUrl: string | null;
      backgroundUrl: string | null;
      gradientIntensity: number | null;
      inviteEnabled: boolean;
      telegramGroupId: string;
      telegramGroupTitle: string;
    }>
  ) =>
    request<{ team: TeamDetail; teams: TeamSummary[] }>(
      `/api/teams/${encodeURIComponent(teamId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    ),

  rotateInvite: (teamId: string) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/invite/rotate`,
      { method: 'POST' }
    ),

  updateStats: (teamId: string, stats: Partial<TeamStats>) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/stats`,
      {
        method: 'PATCH',
        body: JSON.stringify(stats),
      }
    ),

  updateMyProfile: (
    teamId: string,
    data: { nick: string; gameRole: string; steamId64?: string | null }
  ) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/profile`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),

  addMember: (
    teamId: string,
    data: {
      nick: string;
      gameRole: string;
      squad?: 'main' | 'bench';
      teamRole?: TeamRole;
      telegramUsername?: string;
      steamId64?: string | null;
    }
  ) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/members`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),

  updateMember: (
    teamId: string,
    memberId: string,
    data: Partial<{
      nick: string;
      gameRole: string;
      squad: 'main' | 'bench';
      teamRole: TeamRole;
      steamId64: string | null;
    }>
  ) =>
    request<{ team: TeamDetail; teams: TeamSummary[] }>(
      `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    ),

  getTeamLeetify: (teamId: string, refresh = false) =>
    request<TeamLeetifyResponse>(
      `/api/teams/${encodeURIComponent(teamId)}/leetify${refresh ? '?refresh=1' : ''}`
    ),

  getMemberLeetify: (teamId: string, memberId: string, refresh = false) =>
    request<{ player: LeetifyPlayerDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberId)}/leetify${
        refresh ? '?refresh=1' : ''
      }`
    ),

  removeMember: (teamId: string, memberId: string) =>
    request<{ team: TeamDetail; teams: TeamSummary[] }>(
      `/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberId)}`,
      { method: 'DELETE' }
    ),

  swapMembers: (teamId: string, mainPlayerId: string, benchPlayerId: string) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/members/swap`,
      {
        method: 'POST',
        body: JSON.stringify({ mainPlayerId, benchPlayerId }),
      }
    ),

  addMatch: (teamId: string, data: Omit<MatchItem, 'id' | 'responses'>) =>
    request<{ team: TeamDetail; teams: TeamSummary[] }>(
      `/api/teams/${encodeURIComponent(teamId)}/matches`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),

  updateMatch: (
    teamId: string,
    matchId: string,
    data: Partial<Omit<MatchItem, 'id' | 'responses'>>
  ) =>
    request<{ team: TeamDetail; teams: TeamSummary[] }>(
      `/api/teams/${encodeURIComponent(teamId)}/matches/${encodeURIComponent(matchId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    ),

  deleteMatch: (teamId: string, matchId: string) =>
    request<{ team: TeamDetail; teams: TeamSummary[] }>(
      `/api/teams/${encodeURIComponent(teamId)}/matches/${encodeURIComponent(matchId)}`,
      { method: 'DELETE' }
    ),

  setRsvp: (teamId: string, matchId: string, memberId: string, status: RsvpStatus) =>
    request<{ team: TeamDetail; teams: TeamSummary[] }>(
      `/api/teams/${encodeURIComponent(teamId)}/matches/${encodeURIComponent(matchId)}/rsvp`,
      {
        method: 'POST',
        body: JSON.stringify({ memberId, status }),
      }
    ),

  updateMap: (
    teamId: string,
    mapId: CS2MapId,
    data: Partial<{ status: MapStatus; note: string }>
  ) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/maps/${encodeURIComponent(mapId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    ),

  resetMaps: (teamId: string) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/maps/reset`,
      { method: 'POST' }
    ),

  addDemo: (teamId: string, data: Omit<DemoNote, 'id' | 'createdAt'>) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/demos`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),

  updateDemo: (
    teamId: string,
    demoId: string,
    data: Partial<Omit<DemoNote, 'id' | 'createdAt'>>
  ) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/demos/${encodeURIComponent(demoId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    ),

  deleteDemo: (teamId: string, demoId: string) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/demos/${encodeURIComponent(demoId)}`,
      { method: 'DELETE' }
    ),

  saveDashboardLayout: (teamId: string, layout: DashboardWidgetConfig[]) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/dashboard-layout`,
      {
        method: 'PUT',
        body: JSON.stringify({ layout }),
      }
    ),

  addTask: (
    teamId: string,
    data: {
      title: string;
      description?: string;
      category?: TaskCategory;
      assigneeMemberId?: string | null;
      dueDateISO?: string | null;
      status?: TaskStatus;
    }
  ) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/tasks`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),

  updateTask: (
    teamId: string,
    taskId: string,
    data: Partial<{
      title: string;
      description: string;
      category: TaskCategory;
      assigneeMemberId: string | null;
      dueDateISO: string | null;
      status: TaskStatus;
    }>
  ) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/tasks/${encodeURIComponent(taskId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      }
    ),

  deleteTask: (teamId: string, taskId: string) =>
    request<{ team: TeamDetail }>(
      `/api/teams/${encodeURIComponent(teamId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: 'DELETE' }
    ),
};
