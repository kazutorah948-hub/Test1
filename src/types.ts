export type TabId = 'matches' | 'maps' | 'demos' | 'settings';

export type UserMode = 'player' | 'manager';

export type TeamRole = 'manager' | 'coach' | 'captain' | 'player';

export type RsvpStatus = 'ready' | 'late' | 'out' | 'pending';

export type MapStatus = 'none' | 'play' | 'ban';

export type CS2MapId =
  | 'mirage'
  | 'dust2'
  | 'ancient'
  | 'cache'
  | 'inferno'
  | 'anubis'
  | 'nuke';

export type MatchType = 'prac' | 'official';

export const PLAYER_ROLES = [
  'Капитан',
  'Снайпер',
  'Энтри',
  'Люркер',
  'Опорник',
  'Флекс',
  'Саппорт',
] as const;

export const TEAM_ROLE_LABELS: Record<TeamRole, string> = {
  manager: 'Менеджер',
  coach: 'Тренер',
  captain: 'Капитан',
  player: 'Игрок',
};

export interface UserProfile {
  id: string;
  telegramId: number | null;
  username: string | null;
  firstName: string;
  lastName: string | null;
  photoUrl: string | null;
  isPreviewUser: boolean;
}

export interface RosterPlayer {
  id: string;
  userId?: string | null;
  telegramId?: number | null;
  telegramUsername?: string | null;
  nick: string;
  role: string;
  gameRole?: string;
  teamRole?: TeamRole;
  squad?: 'main' | 'bench';
  source?: 'manual' | 'invite' | 'telegram_bot' | 'migration';
}

export interface TeamMember {
  id: string;
  userId: string | null;
  telegramId: number | null;
  telegramUsername: string | null;
  nick: string;
  gameRole: string;
  teamRole: TeamRole;
  squad: 'main' | 'bench';
  source: 'manual' | 'invite' | 'telegram_bot' | 'migration';
  joinedAt: string;
}

export interface MatchItem {
  id: string;
  opponent: string;
  dateISO: string;
  time: string;
  format: 'BO1' | 'BO3' | '2 карты' | '3 карты';
  type: MatchType;
  mapLabel: string;
  responses: Record<string, RsvpStatus>;
}

export interface MapEntry {
  id: CS2MapId;
  name: string;
  code: string;
  note: string;
  status: MapStatus;
}

export interface DemoNote {
  id: string;
  title: string;
  url: string;
  map?: CS2MapId | '';
  body?: string;
  authorUserId?: string | null;
  authorNick?: string | null;
  createdAt: string;
}

export interface TeamStats {
  wins: number;
  losses: number;
  streak: number;
  tournamentNote: string;
}

export interface TeamSummary {
  id: string;
  name: string;
  tag: string;
  logoUrl: string | null;
  myRole: TeamRole;
  myMemberId: string;
  memberCount: number;
  mainCount: number;
  benchCount: number;
  telegramGroupLinked: boolean;
  nextMatch: {
    id: string;
    opponent: string;
    dateISO: string;
    time: string;
    readyCount: number;
  } | null;
}

export interface TeamDetail {
  id: string;
  name: string;
  tag: string;
  logoUrl: string | null;
  inviteCode: string | null;
  inviteEnabled: boolean;
  telegramGroupId: string | null;
  telegramGroupTitle: string | null;
  telegramGroupLinkedAt: string | null;
  createdAt: string;
  updatedAt: string;
  migratedLocalAt: string | null;
  mainRosterLimit: number;
  members: TeamMember[];
  matches: MatchItem[];
  maps: MapEntry[];
  demos: DemoNote[];
  stats: TeamStats;
  myMemberId: string;
  myRole: TeamRole;
}

export interface AppConfig {
  telegramAuthConfigured: boolean;
  previewModeAllowed: boolean;
  botApiConfigured: boolean;
  botUsername: string | null;
}
