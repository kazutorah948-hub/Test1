import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  ActivityEntry,
  ActivityType,
  CS2MapId,
  DatabaseSchema,
  MapEntry,
  TeamMember,
  TeamRecord,
  TeamRole,
  TeamSummary,
  UserRecord,
} from './types.ts';

export const DEFAULT_MAPS: MapEntry[] = [
  { id: 'mirage', name: 'Mirage', code: 'de_mirage', note: '', status: 'none' },
  { id: 'dust2', name: 'Dust2', code: 'de_dust2', note: '', status: 'none' },
  { id: 'ancient', name: 'Ancient', code: 'de_ancient', note: '', status: 'none' },
  { id: 'cache', name: 'Cache', code: 'de_cache', note: '', status: 'none' },
  { id: 'inferno', name: 'Inferno', code: 'de_inferno', note: '', status: 'none' },
  { id: 'anubis', name: 'Anubis', code: 'de_anubis', note: '', status: 'none' },
  { id: 'nuke', name: 'Nuke', code: 'de_nuke', note: '', status: 'none' },
];

export const VALID_MAP_IDS: CS2MapId[] = [
  'mirage',
  'dust2',
  'ancient',
  'cache',
  'inferno',
  'anubis',
  'nuke',
];

export function generateInviteCode(): string {
  return crypto
    .randomBytes(6)
    .toString('base64url')
    .replace(/[^a-zA-Z0-9]/g, 'X')
    .slice(0, 8)
    .toUpperCase();
}

export function generateTeamId(): string {
  return `team-${crypto.randomBytes(5).toString('hex')}`;
}

export function generateEntityId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.LAMBDA_TASK_ROOT
  );
}

function resolveDataFilePath(): string {
  const configured = process.env.DATA_FILE?.trim();

  if (isServerlessRuntime()) {
    if (configured && path.isAbsolute(configured) && configured.startsWith(os.tmpdir())) {
      return configured;
    }
    return path.join(os.tmpdir(), 'teams-db.json');
  }

  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(process.cwd(), 'data', 'teams-db.json');
}

const DATA_FILE = resolveDataFilePath();

let cache: DatabaseSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function createEmptyDb(): DatabaseSchema {
  return {
    schemaVersion: 2,
    users: {},
    teams: {},
  };
}

function isValidSchema(parsed: unknown): parsed is DatabaseSchema {
  return Boolean(
    parsed &&
      typeof parsed === 'object' &&
      'teams' in parsed &&
      'users' in parsed &&
      (parsed as DatabaseSchema).teams &&
      (parsed as DatabaseSchema).users
  );
}

export function getDb(): DatabaseSchema {
  if (cache) return cache;

  if (!fs.existsSync(DATA_FILE)) {
    cache = createEmptyDb();
    persistBestEffort(cache);
    return cache;
  }

  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidSchema(parsed)) {
      cache = createEmptyDb();
      persistBestEffort(cache);
      return cache;
    }
    cache = parsed;
    return cache;
  } catch {
    cache = createEmptyDb();
    persistBestEffort(cache);
    return cache;
  }
}

function persistSync(data: DatabaseSchema): void {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

function persistBestEffort(data: DatabaseSchema): void {
  try {
    persistSync(data);
  } catch (err) {
    console.warn(
      '[store] Не удалось сохранить файл БД на диск (данные остаются в памяти):',
      err instanceof Error ? err.message : err
    );
  }
}

export async function saveDb(): Promise<void> {
  const snapshot = getDb();
  writeQueue = writeQueue
    .catch(() => {})
    .then(() => {
      persistBestEffort(snapshot);
    });
  return writeQueue;
}

export function findMemberForUser(
  team: TeamRecord,
  user: UserRecord
): TeamMember | null {
  return (
    team.members.find(
      (m) =>
        m.userId === user.id ||
        (user.telegramId !== null && m.telegramId === user.telegramId)
    ) ?? null
  );
}

export function appendActivity(
  team: TeamRecord,
  type: ActivityType,
  text: string,
  actorNick: string
): void {
  const entry: ActivityEntry = {
    id: generateEntityId('act'),
    type,
    text: text.slice(0, 140),
    actorNick: actorNick.slice(0, 28),
    createdAt: new Date().toISOString(),
  };
  const existing = Array.isArray(team.activity) ? team.activity : [];
  team.activity = [entry, ...existing].slice(0, 40);
}

export function getTeamsForUser(user: UserRecord): TeamSummary[] {
  const db = getDb();
  const summaries: TeamSummary[] = [];

  for (const team of Object.values(db.teams)) {
    const member = findMemberForUser(team, user);
    if (!member) continue;

    const mainMembers = team.members.filter((m) => m.squad === 'main');
    const benchMembers = team.members.filter((m) => m.squad === 'bench');
    const nextMatchRaw =
      team.matches.find((m) => (m.status ?? 'upcoming') !== 'completed') ??
      team.matches[0] ??
      null;

    summaries.push({
      id: team.id,
      name: team.name,
      tag: team.tag,
      logoUrl: team.logoUrl,
      brandColor: team.brandColor ?? null,
      brandColorSecondary: team.brandColorSecondary ?? null,
      myRole: member.teamRole,
      myMemberId: member.id,
      memberCount: team.members.length,
      mainCount: mainMembers.length,
      benchCount: benchMembers.length,
      telegramGroupLinked: Boolean(team.telegramGroupId),
      nextMatch: nextMatchRaw
        ? {
            id: nextMatchRaw.id,
            opponent: nextMatchRaw.opponent,
            dateISO: nextMatchRaw.dateISO,
            time: nextMatchRaw.time,
            readyCount: mainMembers.filter(
              (m) => nextMatchRaw.responses[m.id] === 'ready'
            ).length,
          }
        : null,
    });
  }

  summaries.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return summaries;
}

export function countManagers(team: TeamRecord): number {
  return team.members.filter((m) => m.teamRole === 'manager').length;
}

export function canManageTeam(role: TeamRole): boolean {
  return role === 'manager';
}

export function canManageMatchesAndRoster(role: TeamRole): boolean {
  return role === 'manager' || role === 'coach' || role === 'captain';
}

export function buildTeamClientView(team: TeamRecord, myMember: TeamMember) {
  const canSeeInvite = canManageMatchesAndRoster(myMember.teamRole);
  return {
    id: team.id,
    name: team.name,
    tag: team.tag,
    logoUrl: team.logoUrl,
    brandColor: team.brandColor ?? null,
    brandColorSecondary: team.brandColorSecondary ?? null,
    bannerUrl: team.bannerUrl ?? null,
    backgroundUrl: team.backgroundUrl ?? null,
    gradientIntensity:
      typeof team.gradientIntensity === 'number' ? team.gradientIntensity : null,
    dashboardLayout: Array.isArray(team.dashboardLayout) ? team.dashboardLayout : [],
    inviteCode: canSeeInvite ? team.inviteCode : null,
    inviteEnabled: team.inviteEnabled,
    telegramGroupId: team.telegramGroupId,
    telegramGroupTitle: team.telegramGroupTitle,
    telegramGroupLinkedAt: team.telegramGroupLinkedAt,
    createdAt: team.createdAt,
    updatedAt: team.updatedAt,
    mainRosterLimit: team.mainRosterLimit,
    members: team.members,
    matches: team.matches,
    maps: team.maps,
    demos: team.demos,
    tasks: Array.isArray(team.tasks) ? team.tasks : [],
    activity: Array.isArray(team.activity) ? team.activity : [],
    stats: team.stats,
    myMemberId: myMember.id,
    myRole: myMember.teamRole,
  };
}

export function formatTeamReminder(team: TeamRecord, matchId?: string) {
  const match =
    (matchId ? team.matches.find((m) => m.id === matchId) : null) ??
    team.matches[0] ??
    null;

  if (!match) {
    return null;
  }

  const mainMembers = team.members.filter((m) => m.squad === 'main');
  const readyCount = mainMembers.filter(
    (m) => match.responses[m.id] === 'ready'
  ).length;

  const pendingMembers = team.members.filter(
    (m) => (match.responses[m.id] ?? 'pending') === 'pending'
  );
  const lateOrOutMain = mainMembers.filter((m) => {
    const s = match.responses[m.id] ?? 'pending';
    return s === 'late' || s === 'out';
  });

  const statusText: Record<string, string> = {
    ready: 'Готов',
    late: 'Опоздаю',
    out: 'Не смогу',
    pending: 'Ожидается',
  };

  const lines: string[] = [
    `${team.name} | ${match.type === 'official' ? 'Официальный матч' : 'Прак'} vs ${match.opponent}`,
    `${match.dateISO}, ${match.time} (${match.format}) · ${match.mapLabel}`,
    `Сбор основы: ${readyCount}/${mainMembers.length} готовы`,
    '',
  ];

  const mention = (m: TeamMember) =>
    m.telegramUsername ? `@${m.telegramUsername}` : m.nick;

  if (pendingMembers.length > 0) {
    lines.push(`Ждём ответ от: ${pendingMembers.map(mention).join(' ')}`);
  } else {
    lines.push('Весь состав уже отметился по готовности.');
  }

  if (lateOrOutMain.length > 0) {
    lines.push(
      `Нужен контроль: ${lateOrOutMain
        .map((m) => `${mention(m)} (${statusText[match.responses[m.id] ?? 'pending']})`)
        .join(', ')}`
    );
  }

  lines.push('', `Отметьтесь в мини-приложении ${team.name}.`);

  return {
    matchId: match.id,
    opponent: match.opponent,
    text: lines.join('\n'),
    pendingMembers: pendingMembers.map((m) => ({
      memberId: m.id,
      nick: m.nick,
      telegramId: m.telegramId,
      telegramUsername: m.telegramUsername,
    })),
    lateOrOutMain: lateOrOutMain.map((m) => ({
      memberId: m.id,
      nick: m.nick,
      status: match.responses[m.id] ?? 'pending',
      telegramId: m.telegramId,
      telegramUsername: m.telegramUsername,
    })),
  };
}
