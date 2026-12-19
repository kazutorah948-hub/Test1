export type TabId = 'matches' | 'maps' | 'demos';

export type UserMode = 'player' | 'manager';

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

export interface RosterPlayer {
  id: string;
  nick: string;
  role: string;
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
  createdAt: string;
}

export interface AppState {
  activePlayerId: string;
  userMode: UserMode;
  managerName: string;
  mainRoster: RosterPlayer[];
  benchRoster: RosterPlayer[];
  matches: MatchItem[];
  maps: MapEntry[];
  demos: DemoNote[];
}
