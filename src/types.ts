export type TabId = 'dashboard' | 'matches' | 'maps' | 'demos' | 'settings';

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

export type MatchType =
  | 'training'
  | 'prac'
  | 'official'
  | 'tournament'
  | 'demo_review'
  | 'meeting';

export type MatchFormat = 'BO1' | 'BO3' | 'BO5' | '2 карты' | '3 карты';

export type MatchStatus = 'upcoming' | 'completed';

export type MatchResult = 'win' | 'loss' | 'draw';

export interface PlayedMapResult {
  mapId: CS2MapId;
  ourScore: number;
  opponentScore: number;
}

export type ActivityType =
  | 'team'
  | 'match'
  | 'roster'
  | 'demo'
  | 'map'
  | 'task'
  | 'settings';

export type DashboardWidgetId =
  | 'next_match'
  | 'week_schedule'
  | 'main_roster'
  | 'team_stats'
  | 'player_form'
  | 'recent_activity'
  | 'team_tasks'
  | 'map_pool'
  | 'recent_results';

export type DashboardWidgetSize = 'sm' | 'md' | 'lg' | 'full';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  size: DashboardWidgetSize;
  visible: boolean;
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';

export type TaskCategory = 'demo' | 'tactics' | 'rsvp' | 'map' | 'general';

export interface TeamTask {
  id: string;
  title: string;
  description: string;
  category: TaskCategory;
  assigneeMemberId: string | null;
  dueDateISO: string | null;
  status: TaskStatus;
  createdByMemberId: string;
  createdAt: string;
  updatedAt: string;
}

export const MATCH_TYPE_LABELS: Record<MatchType, string> = {
  training: 'Тренировка',
  prac: 'Прак',
  official: 'Официальный матч',
  tournament: 'Турнир',
  demo_review: 'Разбор демок',
  meeting: 'Собрание',
};

export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> = {
  demo: 'Демка',
  tactics: 'Тактика',
  rsvp: 'Подтверждение',
  map: 'Карта',
  general: 'Общее',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'К выполнению',
  in_progress: 'В работе',
  done: 'Готово',
};

export interface ActivityEntry {
  id: string;
  type: ActivityType;
  text: string;
  actorNick: string;
  createdAt: string;
}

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
  steamId64?: string | null;
  nick: string;
  role: string;
  gameRole?: string;
  teamRole?: TeamRole;
  squad?: 'main' | 'bench';
  source?: 'manual' | 'invite' | 'telegram_bot';
}

export interface TeamMember {
  id: string;
  userId: string | null;
  telegramId: number | null;
  telegramUsername: string | null;
  steamId64?: string | null;
  nick: string;
  gameRole: string;
  teamRole: TeamRole;
  squad: 'main' | 'bench';
  source: 'manual' | 'invite' | 'telegram_bot';
  joinedAt: string;
}

export interface MatchItem {
  id: string;
  opponent: string;
  dateISO: string;
  time: string;
  format: MatchFormat;
  type: MatchType;
  mapLabel: string;
  status?: MatchStatus;
  ourScore?: number | null;
  opponentScore?: number | null;
  result?: MatchResult | null;
  playedMaps?: PlayedMapResult[];
  opponentLogoUrl?: string | null;
  notes?: string;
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
  pinned?: boolean;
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
  brandColor: string | null;
  brandColorSecondary?: string | null;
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
  brandColor: string | null;
  brandColorSecondary?: string | null;
  bannerUrl?: string | null;
  backgroundUrl?: string | null;
  gradientIntensity?: number | null;
  dashboardLayout?: DashboardWidgetConfig[];
  inviteCode: string | null;
  inviteEnabled: boolean;
  telegramGroupId: string | null;
  telegramGroupTitle: string | null;
  telegramGroupLinkedAt: string | null;
  createdAt: string;
  updatedAt: string;
  mainRosterLimit: number;
  members: TeamMember[];
  matches: MatchItem[];
  maps: MapEntry[];
  demos: DemoNote[];
  tasks?: TeamTask[];
  activity: ActivityEntry[];
  stats: TeamStats;
  myMemberId: string;
  myRole: TeamRole;
}

export interface AppConfig {
  telegramAuthConfigured: boolean;
  previewModeAllowed: boolean;
  botApiConfigured: boolean;
  botUsername: string | null;
  leetifyConfigured: boolean;
}

export type LeetifyStatus =
  | 'ok'
  | 'unlinked'
  | 'unconfigured'
  | 'not_found'
  | 'private'
  | 'rate_limited'
  | 'error';

export type LeetifyMatchOutcome = 'win' | 'loss' | 'draw' | 'unknown';

export interface LeetifyMatchItem {
  id: string;
  finishedAt: string | null;
  mapName: string;
  dataSource: string | null;
  outcome: LeetifyMatchOutcome;
  ourScore: number | null;
  opponentScore: number | null;
  leetifyRating: number | null;
  ctLeetifyRating: number | null;
  tLeetifyRating: number | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  kd: number | null;
  damage: number | null;
  rounds: number | null;
  adr: number | null;
  hsKills: number | null;
  hsPct: number | null;
  reactionTimeMs: number | null;
  preaim: number | null;
  accuracyEnemySpotted: number | null;
  sprayAccuracy: number | null;
}

export interface LeetifyPlayerSummary {
  memberId: string;
  steamId64: string | null;
  status: LeetifyStatus;
  error: string | null;
  privacyMode: string | null;
  leetifyName: string | null;
  leetifyId: string | null;
  premier: number | null;
  leetifyRating: number | null;
  aim: number | null;
  positioning: number | null;
  utility: number | null;
  ctLeetify: number | null;
  tLeetify: number | null;
  kd: number | null;
  adr: number | null;
  winrate: number | null;
  hsPct: number | null;
  reactionTimeMs: number | null;
  preaim: number | null;
  accuracyEnemySpotted: number | null;
  sprayAccuracy: number | null;
  totalMatches: number | null;
  recentMatchesCount: number;
  recentWins: number;
  recentLosses: number;
  recentDraws: number;
  hasDetailedMatchStats: boolean;
  fetchedAt: string | null;
  cached: boolean;
  stale: boolean;
  cooldownRemainingSec: number;
  retryAfterSec: number | null;
}

export interface LeetifyPlayerDetail extends LeetifyPlayerSummary {
  matches: LeetifyMatchItem[];
}

export interface TeamLeetifyResponse {
  configured: boolean;
  players: LeetifyPlayerSummary[];
  fetchedAt: string;
}
