import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  CS2MapId,
  DatabaseSchema,
  MapEntry,
  TeamMember,
  TeamRecord,
  TeamRole,
  TeamSummary,
  UserRecord,
} from './types.ts';

export const XFIGHT_TEAM_ID = 'team-xfight';
export const DEFAULT_MAPS: MapEntry[] = [
  {
    id: 'mirage',
    name: 'Mirage',
    code: 'de_mirage',
    note: 'Сильный выход на A, нужна доработка коннектора',
    status: 'none',
  },
  {
    id: 'dust2',
    name: 'Dust2',
    code: 'de_dust2',
    note: 'Не хватает вариантов агрессии под лонг',
    status: 'none',
  },
  {
    id: 'ancient',
    name: 'Ancient',
    code: 'de_ancient',
    note: 'Контроль мида и пещеры с первых раундов',
    status: 'none',
  },
  {
    id: 'cache',
    name: 'Cache',
    code: 'de_cache',
    note: 'Разобрать раскидки под A main и мид-венты',
    status: 'none',
  },
  {
    id: 'inferno',
    name: 'Inferno',
    code: 'de_inferno',
    note: 'Отработать ретейки B и флешки на банан',
    status: 'none',
  },
  {
    id: 'anubis',
    name: 'Anubis',
    code: 'de_anubis',
    note: 'Доучить смоки на канал и мид-двери',
    status: 'none',
  },
  {
    id: 'nuke',
    name: 'Nuke',
    code: 'de_nuke',
    note: 'Синхронизация CT-стороны на улице и рампе',
    status: 'none',
  },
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

function getRelativeISODate(offsetDays: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function generateInviteCode(): string {
  return crypto.randomBytes(6).toString('base64url').replace(/[^a-zA-Z0-9]/g, 'X').slice(0, 8).toUpperCase();
}

export function generateTeamId(): string {
  return `team-${crypto.randomBytes(5).toString('hex')}`;
}

export function generateEntityId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

function buildInitialXfightTeam(): TeamRecord {
  const now = new Date().toISOString();
  const members: TeamMember[] = [
    {
      id: 'p1',
      userId: null,
      telegramId: null,
      telegramUsername: null,
      nick: 'miraX',
      gameRole: 'Капитан',
      teamRole: 'manager',
      squad: 'main',
      source: 'migration',
      joinedAt: now,
    },
    {
      id: 'p2',
      userId: null,
      telegramId: null,
      telegramUsername: null,
      nick: 'renzo',
      gameRole: 'Снайпер',
      teamRole: 'player',
      squad: 'main',
      source: 'migration',
      joinedAt: now,
    },
    {
      id: 'p3',
      userId: null,
      telegramId: null,
      telegramUsername: null,
      nick: 'kaito',
      gameRole: 'Энтри',
      teamRole: 'captain',
      squad: 'main',
      source: 'migration',
      joinedAt: now,
    },
    {
      id: 'p4',
      userId: null,
      telegramId: null,
      telegramUsername: null,
      nick: 'dante',
      gameRole: 'Люркер',
      teamRole: 'player',
      squad: 'main',
      source: 'migration',
      joinedAt: now,
    },
    {
      id: 'p5',
      userId: null,
      telegramId: null,
      telegramUsername: null,
      nick: 'volk',
      gameRole: 'Опорник',
      teamRole: 'player',
      squad: 'main',
      source: 'migration',
      joinedAt: now,
    },
    {
      id: 'b1',
      userId: null,
      telegramId: null,
      telegramUsername: null,
      nick: 'nord',
      gameRole: 'Флекс',
      teamRole: 'player',
      squad: 'bench',
      source: 'migration',
      joinedAt: now,
    },
    {
      id: 'b2',
      userId: null,
      telegramId: null,
      telegramUsername: null,
      nick: 'sova',
      gameRole: 'Саппорт',
      teamRole: 'coach',
      squad: 'bench',
      source: 'migration',
      joinedAt: now,
    },
  ];

  const maps: MapEntry[] = DEFAULT_MAPS.map((m) => {
    if (m.id === 'mirage' || m.id === 'ancient') return { ...m, status: 'play' };
    if (m.id === 'dust2' || m.id === 'nuke') return { ...m, status: 'ban' };
    return { ...m };
  });

  return {
    id: XFIGHT_TEAM_ID,
    name: 'x-fight',
    tag: 'XF',
    logoUrl: null,
    inviteCode: 'XFIGHT01',
    inviteEnabled: true,
    telegramGroupId: null,
    telegramGroupTitle: null,
    telegramGroupLinkedAt: null,
    createdByUserId: 'system-migration',
    createdAt: now,
    updatedAt: now,
    migratedLocalAt: null,
    mainRosterLimit: 5,
    members,
    matches: [
      {
        id: 'm-1',
        opponent: 'Nordic Pulse',
        dateISO: getRelativeISODate(0),
        time: '20:00',
        format: 'BO3',
        type: 'prac',
        mapLabel: 'Mirage / Ancient',
        responses: {
          p1: 'pending',
          p2: 'ready',
          p3: 'ready',
          p4: 'ready',
          p5: 'late',
          b1: 'ready',
          b2: 'pending',
        },
      },
      {
        id: 'm-2',
        opponent: 'RedLine Five',
        dateISO: getRelativeISODate(1),
        time: '21:30',
        format: '2 карты',
        type: 'prac',
        mapLabel: 'Inferno / Anubis',
        responses: {
          p1: 'ready',
          p2: 'ready',
          p3: 'late',
          p4: 'pending',
          p5: 'ready',
          b1: 'ready',
          b2: 'out',
        },
      },
      {
        id: 'm-3',
        opponent: 'Krakow Academy',
        dateISO: getRelativeISODate(3),
        time: '19:00',
        format: 'BO3',
        type: 'official',
        mapLabel: 'ESEA Main · Раунд 4',
        responses: {
          p1: 'ready',
          p2: 'ready',
          p3: 'ready',
          p4: 'ready',
          p5: 'pending',
          b1: 'ready',
          b2: 'ready',
        },
      },
      {
        id: 'm-4',
        opponent: 'Baltic Core',
        dateISO: getRelativeISODate(5),
        time: '20:30',
        format: 'BO1',
        type: 'prac',
        mapLabel: 'Cache (тест)',
        responses: {
          p1: 'pending',
          p2: 'ready',
          p3: 'out',
          p4: 'pending',
          p5: 'ready',
          b1: 'ready',
          b2: 'pending',
        },
      },
    ],
    maps,
    demos: [
      {
        id: 'd-1',
        title: 'Разбор атаки A против IronFive (13:9)',
        url: 'https://www.faceit.com',
        map: 'mirage',
        body: 'Смотреть 4–9 раунды: хороший тайминг под смок джангл и быстрый размен из дворца.',
        createdAt: getRelativeISODate(-1),
      },
      {
        id: 'd-2',
        title: 'Контроль мида и краба за CT',
        url: 'https://www.youtube.com',
        map: 'ancient',
        body: 'Связка kaito + dante в дефолте. Молотов на вход в пещеру на 1:47.',
        createdAt: getRelativeISODate(-3),
      },
      {
        id: 'd-3',
        title: 'Защита B: сетап через ранний смок',
        url: 'https://www.hltv.org',
        map: 'inferno',
        body: 'Пересмотреть позиции volk при фаст-пуше банана на форс-бае.',
        createdAt: getRelativeISODate(-5),
      },
      {
        id: 'd-4',
        title: 'Идеи для пистолетных раундов T',
        url: '',
        map: 'anubis',
        body: 'Выход 4 человека через канал под быструю бомбу на B, люрк через мид с задержкой 8 секунд.',
        createdAt: getRelativeISODate(-6),
      },
    ],
    stats: {
      wins: 14,
      losses: 6,
      streak: 3,
      tournamentNote: 'ESEA Main · Сезон 52',
    },
  };
}

function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.LAMBDA_TASK_ROOT
  );
}

function resolveDataFilePath(): { dataFile: string; seedSourceFile: string | null } {
  const configured = process.env.DATA_FILE?.trim();
  const cwdPath = path.resolve(process.cwd(), 'data', 'teams-db.json');

  if (isServerlessRuntime()) {
    const tmpTarget =
      configured && path.isAbsolute(configured) && configured.startsWith(os.tmpdir())
        ? configured
        : path.join(os.tmpdir(), 'xfight-teams-db.json');

    let seedSourceFile: string | null = null;
    if (configured) {
      const resolvedConfigured = path.resolve(configured);
      if (resolvedConfigured !== tmpTarget && fs.existsSync(resolvedConfigured)) {
        seedSourceFile = resolvedConfigured;
      }
    }
    if (!seedSourceFile && fs.existsSync(cwdPath)) {
      seedSourceFile = cwdPath;
    }
    const rootTeamsJson = path.resolve(process.cwd(), 'teams.json');
    if (!seedSourceFile && fs.existsSync(rootTeamsJson)) {
      seedSourceFile = rootTeamsJson;
    }

    return { dataFile: tmpTarget, seedSourceFile };
  }

  if (configured) {
    return { dataFile: path.resolve(configured), seedSourceFile: null };
  }
  return { dataFile: cwdPath, seedSourceFile: null };
}

const { dataFile: DATA_FILE, seedSourceFile: SEED_SOURCE_FILE } = resolveDataFilePath();

let cache: DatabaseSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function createInitialDb(): DatabaseSchema {
  return {
    schemaVersion: 1,
    users: {},
    teams: {
      [XFIGHT_TEAM_ID]: buildInitialXfightTeam(),
    },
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

  if (!fs.existsSync(DATA_FILE) && SEED_SOURCE_FILE && fs.existsSync(SEED_SOURCE_FILE)) {
    try {
      const rawSeed = fs.readFileSync(SEED_SOURCE_FILE, 'utf8');
      const parsedSeed = JSON.parse(rawSeed) as unknown;
      if (isValidSchema(parsedSeed)) {
        if (!parsedSeed.teams[XFIGHT_TEAM_ID]) {
          parsedSeed.teams[XFIGHT_TEAM_ID] = buildInitialXfightTeam();
        }
        cache = parsedSeed;
        persistBestEffort(cache);
        return cache;
      }
    } catch {
      // Fall through to default initialization
    }
  }

  if (!fs.existsSync(DATA_FILE)) {
    cache = createInitialDb();
    persistBestEffort(cache);
    return cache;
  }

  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidSchema(parsed)) {
      cache = createInitialDb();
      persistBestEffort(cache);
      return cache;
    }
    if (!parsed.teams[XFIGHT_TEAM_ID]) {
      parsed.teams[XFIGHT_TEAM_ID] = buildInitialXfightTeam();
      persistBestEffort(parsed);
    }
    cache = parsed;
    return cache;
  } catch {
    cache = createInitialDb();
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

export function getTeamsForUser(user: UserRecord): TeamSummary[] {
  const db = getDb();
  const summaries: TeamSummary[] = [];

  for (const team of Object.values(db.teams)) {
    const member = findMemberForUser(team, user);
    if (!member) continue;

    const mainMembers = team.members.filter((m) => m.squad === 'main');
    const benchMembers = team.members.filter((m) => m.squad === 'bench');
    const nextMatchRaw = team.matches[0] ?? null;

    summaries.push({
      id: team.id,
      name: team.name,
      tag: team.tag,
      logoUrl: team.logoUrl,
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
    inviteCode: canSeeInvite ? team.inviteCode : null,
    inviteEnabled: team.inviteEnabled,
    telegramGroupId: team.telegramGroupId,
    telegramGroupTitle: team.telegramGroupTitle,
    telegramGroupLinkedAt: team.telegramGroupLinkedAt,
    createdAt: team.createdAt,
    updatedAt: team.updatedAt,
    migratedLocalAt: team.migratedLocalAt,
    mainRosterLimit: team.mainRosterLimit,
    members: team.members,
    matches: team.matches,
    maps: team.maps,
    demos: team.demos,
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
