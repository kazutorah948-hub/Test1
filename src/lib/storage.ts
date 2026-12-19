import type { AppState, CS2MapId, MapEntry } from '../types';
import {
  INITIAL_BENCH_ROSTER,
  INITIAL_MAIN_ROSTER,
  INITIAL_MAPS,
  INITIAL_STATE,
} from '../data/seed';

const STORAGE_KEY = 'xfight_cs2_state_v2';
const LEGACY_KEY = 'xfight_cs2_state_v1';

const REQUIRED_MAP_IDS: CS2MapId[] = [
  'mirage',
  'dust2',
  'ancient',
  'cache',
  'inferno',
  'anubis',
  'nuke',
];

function migrateMaps(rawMaps: unknown): MapEntry[] {
  if (!Array.isArray(rawMaps)) return INITIAL_MAPS;

  const byId = new Map<string, { status?: MapEntry['status']; note?: string }>();
  for (const item of rawMaps) {
    if (item && typeof item === 'object' && 'id' in item) {
      const entry = item as { id: string; status?: MapEntry['status']; note?: string };
      byId.set(entry.id, { status: entry.status, note: entry.note });
    }
  }

  return REQUIRED_MAP_IDS.map((id) => {
    const base = INITIAL_MAPS.find((m) => m.id === id)!;
    const saved = byId.get(id);
    if (!saved) return base;
    const validStatus =
      saved.status === 'play' || saved.status === 'ban' || saved.status === 'none'
        ? saved.status
        : base.status;
    return {
      ...base,
      status: validStatus,
      note: typeof saved.note === 'string' && saved.note.trim() ? saved.note : base.note,
    };
  });
}

export function loadAppState(): AppState {
  if (typeof window === 'undefined') return INITIAL_STATE;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<AppState>;

    const mainRoster =
      Array.isArray(parsed.mainRoster) && parsed.mainRoster.length === 5
        ? parsed.mainRoster
        : INITIAL_MAIN_ROSTER;

    const benchRoster = Array.isArray(parsed.benchRoster)
      ? parsed.benchRoster
      : INITIAL_BENCH_ROSTER;

    const matches =
      Array.isArray(parsed.matches) && parsed.matches.length > 0
        ? parsed.matches
        : INITIAL_STATE.matches;

    const demos = Array.isArray(parsed.demos) ? parsed.demos : INITIAL_STATE.demos;

    const allIds = new Set([...mainRoster, ...benchRoster].map((p) => p.id));
    const activePlayerId =
      typeof parsed.activePlayerId === 'string' && allIds.has(parsed.activePlayerId)
        ? parsed.activePlayerId
        : mainRoster[0].id;

    return {
      activePlayerId,
      userMode: parsed.userMode === 'manager' ? 'manager' : 'player',
      managerName:
        typeof parsed.managerName === 'string' && parsed.managerName.trim()
          ? parsed.managerName
          : INITIAL_STATE.managerName,
      mainRoster,
      benchRoster,
      matches,
      maps: migrateMaps(parsed.maps),
      demos,
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function saveAppState(state: AppState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function normalizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function formatRussianDate(dateISO: string): string {
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  const [year, month, day] = dateISO.split('-').map(Number);
  if (!year || !month || !day) return dateISO;

  const target = new Date(year, month - 1, day, 12, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  if (diffDays === 0) return 'Сегодня';
  if (diffDays === 1) return 'Завтра';
  if (diffDays === -1) return 'Вчера';

  const formatter = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const text = formatter.format(target);
  return text.charAt(0).toUpperCase() + text.slice(1).replace(/\.$/, '');
}
