import express, { type Request, type Response } from 'express';
import {
  isBotApiConfigured,
  isTelegramAuthConfigured,
  requireAuth,
  requireBotApiKey,
  sanitizeExternalUrl,
  sanitizeLogoUrl,
  signSessionToken,
  verifyTelegramInitData,
  type AuthenticatedRequest,
} from './auth.ts';
import {
  DEFAULT_MAPS,
  VALID_MAP_IDS,
  appendActivity,
  buildTeamClientView,
  canManageMatchesAndRoster,
  canManageTeam,
  countManagers,
  findMemberForUser,
  formatTeamReminder,
  generateEntityId,
  generateInviteCode,
  generateTeamId,
  getDb,
  getTeamsForUser,
  saveDb,
} from './store.ts';
import {
  checkUserRateLimit,
  getPlayerLeetifyDetail,
  getTeamLeetifySummaries,
  isLeetifyConfigured,
  normalizeSteamId64,
} from './leetify.ts';
import type {
  CS2MapId,
  DashboardWidgetConfig,
  DashboardWidgetId,
  DashboardWidgetSize,
  DemoNote,
  MapStatus,
  MatchFormat,
  MatchItem,
  MatchResult,
  MatchStatus,
  MatchType,
  PlayedMapResult,
  RsvpStatus,
  TaskCategory,
  TaskStatus,
  TeamMember,
  TeamRecord,
  TeamRole,
  TeamTask,
  UserRecord,
} from './types.ts';

const VALID_TEAM_ROLES: TeamRole[] = ['manager', 'coach', 'captain', 'player'];
const VALID_RSVP: RsvpStatus[] = ['ready', 'late', 'out', 'pending'];
const VALID_MAP_STATUS: MapStatus[] = ['none', 'play', 'ban'];
const VALID_MATCH_FORMATS: MatchFormat[] = ['BO1', 'BO3', 'BO5', '2 карты', '3 карты'];
const VALID_MATCH_TYPES: MatchType[] = [
  'training',
  'prac',
  'official',
  'tournament',
  'demo_review',
  'meeting',
];
const VALID_MATCH_STATUSES: MatchStatus[] = ['upcoming', 'completed'];
const VALID_MATCH_RESULTS: MatchResult[] = ['win', 'loss', 'draw'];
const VALID_WIDGET_IDS: DashboardWidgetId[] = [
  'next_match',
  'week_schedule',
  'main_roster',
  'team_stats',
  'player_form',
  'recent_activity',
  'team_tasks',
  'map_pool',
  'recent_results',
];
const VALID_WIDGET_SIZES: DashboardWidgetSize[] = ['sm', 'md', 'lg', 'full'];
const VALID_TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'done'];
const VALID_TASK_CATEGORIES: TaskCategory[] = ['demo', 'tactics', 'rsvp', 'map', 'general'];

function sanitizeMediaUrl(raw: unknown, maxDataLen = 700_000): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= maxDataLen ? trimmed : undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return trimmed.slice(0, 500);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeHexColor(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toUpperCase();
  return undefined;
}

function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function getAuthUser(req: AuthenticatedRequest): UserRecord | null {
  if (!req.auth) return null;
  const db = getDb();
  return db.users[req.auth.userId] ?? null;
}

function resolveTeamAccess(
  req: AuthenticatedRequest,
  res: Response
): { user: UserRecord; team: TeamRecord; member: TeamMember } | null {
  const user = getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Пользователь сессии не найден' });
    return null;
  }
  const teamId = String(req.params.teamId ?? '');
  const db = getDb();
  const team = db.teams[teamId];
  if (!team) {
    res.status(404).json({ error: 'Команда не найдена' });
    return null;
  }
  const member = findMemberForUser(team, user);
  if (!member) {
    res.status(403).json({ error: 'Нет доступа к этой команде' });
    return null;
  }
  return { user, team, member };
}

function normalizeTag(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-ZА-ЯЁ0-9_-]/g, '')
    .slice(0, 8);
}

function normalizeNick(raw: unknown, fallback = 'Player'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().slice(0, 24);
  return cleaned || fallback;
}

function cleanString(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function extractInviteCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('?')) {
    const query = trimmed.slice(trimmed.indexOf('?') + 1).split('#')[0] ?? '';
    const params = new URLSearchParams(query);
    const inviteParam = params.get('invite');
    if (inviteParam) return inviteParam.trim().toUpperCase();
    const startAppParam = params.get('startapp');
    if (startAppParam) {
      return startAppParam.trim().replace(/^join_/i, '').toUpperCase();
    }
  }
  return trimmed.replace(/^join_/i, '').toUpperCase();
}

function generateUniqueInviteCode(): string {
  const db = getDb();
  const existing = new Set(
    Object.values(db.teams).map((t) => t.inviteCode.toUpperCase())
  );
  for (let i = 0; i < 10; i++) {
    const candidate = generateInviteCode();
    if (!existing.has(candidate.toUpperCase())) return candidate;
  }
  return generateInviteCode();
}

function findTeamByInviteCode(code: string): TeamRecord | null {
  const normalized = extractInviteCode(code);
  if (!normalized) return null;
  const db = getDb();
  return (
    Object.values(db.teams).find(
      (t) => t.inviteEnabled && t.inviteCode.toUpperCase() === normalized
    ) ?? null
  );
}

/**
 * Creates the Express API application without calling app.listen()
 * so it can be mounted both by the local dev server (server.ts)
 * and by Vercel Serverless Functions (api/index.ts).
 */
export function createApiApp() {
  // Ensure database storage is initialized (starts empty with no demo teams)
  getDb();

  const app = express();
  app.disable('x-powered-by');

  const jsonParser = express.json({ limit: '2mb' });
  app.use((req, res, next) => {
    // Vercel Node.js runtime may pre-parse req.body before invoking Express.
    // Avoid waiting on an already-consumed stream inside body-parser.
    if (req.body !== undefined) {
      if (
        typeof req.body === 'string' &&
        (req.headers['content-type'] ?? '').toLowerCase().includes('application/json')
      ) {
        try {
          req.body = req.body.length > 0 ? JSON.parse(req.body) : {};
        } catch {
          res.status(400).json({ error: 'Некорректный JSON в теле запроса' });
          return;
        }
      }
      (req as Request & { _body?: boolean })._body = true;
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---------------------------------------------------------------------------
  // Public runtime config
  // ---------------------------------------------------------------------------
  app.get('/api/config', (_req: Request, res: Response) => {
    const botUsername = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, '') || null;
    res.json({
      telegramAuthConfigured: isTelegramAuthConfigured(),
      previewModeAllowed: !isTelegramAuthConfigured(),
      botApiConfigured: isBotApiConfigured(),
      botUsername,
      leetifyConfigured: isLeetifyConfigured(),
    });
  });

  // ---------------------------------------------------------------------------
  // Auth: Telegram WebApp initData HMAC-SHA256 verification
  // ---------------------------------------------------------------------------
  app.post('/api/auth/telegram', async (req: Request, res: Response) => {
    const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
    const verified = verifyTelegramInitData(initData);
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }

    const db = getDb();
    const userId = `tg-${verified.user.id}`;
    const now = new Date().toISOString();
    const existing = db.users[userId];

    const user: UserRecord = {
      id: userId,
      telegramId: verified.user.id,
      username: verified.user.username ?? existing?.username ?? null,
      firstName: verified.user.first_name,
      lastName: verified.user.last_name ?? null,
      photoUrl: sanitizeExternalUrl(verified.user.photo_url) || null,
      isPreviewUser: false,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    db.users[userId] = user;

    // Link userId to any existing roster entries pre-registered by telegramId or username
    for (const team of Object.values(db.teams)) {
      for (const m of team.members) {
        if (m.telegramId === verified.user.id && !m.userId) {
          m.userId = userId;
          if (!m.telegramUsername && user.username) {
            m.telegramUsername = user.username;
          }
        }
      }
    }

    await saveDb();

    const token = signSessionToken({ userId: user.id, telegramId: user.telegramId });
    res.json({
      token,
      user,
      startParam: verified.startParam,
      teams: getTeamsForUser(user),
    });
  });

  // ---------------------------------------------------------------------------
  // Auth: Browser preview session (disabled automatically if TELEGRAM_BOT_TOKEN is set)
  // ---------------------------------------------------------------------------
  app.post('/api/auth/preview', async (req: Request, res: Response) => {
    if (isTelegramAuthConfigured()) {
      res.status(403).json({
        error: 'Предпросмотр отключён, так как активна проверка Telegram-авторизации.',
      });
      return;
    }

    const db = getDb();
    const userId = 'preview-user';
    const now = new Date().toISOString();
    const requestedName = cleanString(req.body?.displayName, 24);
    const existing = db.users[userId];

    const user: UserRecord = {
      id: userId,
      telegramId: null,
      username: existing?.username ?? null,
      firstName: requestedName || existing?.firstName || 'Manager',
      lastName: null,
      photoUrl: null,
      isPreviewUser: true,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    db.users[userId] = user;

    await saveDb();

    const token = signSessionToken({ userId: user.id, telegramId: null });
    res.json({
      token,
      user,
      teams: getTeamsForUser(user),
    });
  });

  app.get('/api/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Сессия недействительна' });
      return;
    }
    res.json({
      user,
      teams: getTeamsForUser(user),
    });
  });

  // ---------------------------------------------------------------------------
  // Teams: list, create, join by invite code
  // ---------------------------------------------------------------------------
  app.get('/api/teams', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Сессия недействительна' });
      return;
    }
    res.json({ teams: getTeamsForUser(user) });
  });

  app.get('/api/invites/:code', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const team = findTeamByInviteCode(String(req.params.code ?? ''));
    if (!team) {
      res.status(404).json({ error: 'Ссылка-приглашение недействительна или отключена' });
      return;
    }
    res.json({
      teamId: team.id,
      name: team.name,
      tag: team.tag,
      logoUrl: team.logoUrl,
      memberCount: team.members.length,
    });
  });

  app.post('/api/teams', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Сессия недействительна' });
      return;
    }

    const name = cleanString(req.body?.name, 40);
    const tag = normalizeTag(req.body?.tag);
    const logoUrl = sanitizeLogoUrl(req.body?.logoUrl);

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Укажите название команды (от 2 символов)' });
      return;
    }
    if (!tag || tag.length < 2) {
      res.status(400).json({ error: 'Укажите тег команды (2–8 символов)' });
      return;
    }
    if (req.body?.logoUrl && logoUrl === null) {
      res.status(400).json({
        error: 'Некорректный логотип (допустимы PNG/JPEG/WebP до 250 КБ или https:// ссылка)',
      });
      return;
    }

    const now = new Date().toISOString();
    const teamId = generateTeamId();
    const creatorMember: TeamMember = {
      id: generateEntityId('mem'),
      userId: user.id,
      telegramId: user.telegramId,
      telegramUsername: user.username,
      nick: normalizeNick(req.body?.creatorNick || user.username || user.firstName),
      gameRole: cleanString(req.body?.creatorGameRole, 20) || 'Капитан',
      teamRole: 'manager',
      squad: 'main',
      source: 'manual',
      joinedAt: now,
    };

    const brandColor = sanitizeHexColor(req.body?.brandColor) ?? null;

    const newTeam: TeamRecord = {
      id: teamId,
      name,
      tag,
      logoUrl,
      brandColor,
      inviteCode: generateUniqueInviteCode(),
      inviteEnabled: true,
      telegramGroupId: null,
      telegramGroupTitle: null,
      telegramGroupLinkedAt: null,
      createdByUserId: user.id,
      createdAt: now,
      updatedAt: now,
      mainRosterLimit: 5,
      members: [creatorMember],
      matches: [],
      maps: DEFAULT_MAPS.map((m) => ({ ...m })),
      demos: [],
      activity: [],
      stats: {
        wins: 0,
        losses: 0,
        streak: 0,
        tournamentNote: '',
      },
    };

    appendActivity(newTeam, 'team', `Команда ${name} создана`, creatorMember.nick);

    const db = getDb();
    db.teams[teamId] = newTeam;
    await saveDb();

    res.status(201).json({
      team: buildTeamClientView(newTeam, creatorMember),
      teams: getTeamsForUser(user),
    });
  });

  app.post('/api/teams/join', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Сессия недействительна' });
      return;
    }

    const rawCode = cleanString(req.body?.inviteCode, 256);
    const extractedCode = extractInviteCode(rawCode);

    const team = findTeamByInviteCode(extractedCode);
    if (!team) {
      res.status(404).json({ error: 'Команда по этому коду приглашения не найдена' });
      return;
    }

    let member = findMemberForUser(team, user);
    if (!member) {
      const mainCount = team.members.filter((m) => m.squad === 'main').length;
      const now = new Date().toISOString();
      member = {
        id: generateEntityId('mem'),
        userId: user.id,
        telegramId: user.telegramId,
        telegramUsername: user.username,
        nick: normalizeNick(req.body?.nick || user.username || user.firstName),
        gameRole: cleanString(req.body?.gameRole, 20) || 'Флекс',
        teamRole: 'player',
        squad: mainCount < team.mainRosterLimit ? 'main' : 'bench',
        source: 'invite',
        joinedAt: now,
      };
      team.members.push(member);
      appendActivity(team, 'roster', `${member.nick} вступил в команду`, member.nick);
      team.updatedAt = now;
      await saveDb();
    }

    res.json({
      team: buildTeamClientView(team, member),
      teams: getTeamsForUser(user),
    });
  });

  // ---------------------------------------------------------------------------
  // Single Team CRUD (strict membership + RBAC)
  // ---------------------------------------------------------------------------
  app.get('/api/teams/:teamId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const ctx = resolveTeamAccess(req, res);
    if (!ctx) return;
    res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
  });

  app.patch('/api/teams/:teamId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ctx = resolveTeamAccess(req, res);
    if (!ctx) return;
    if (!canManageTeam(ctx.member.teamRole)) {
      res.status(403).json({ error: 'Изменять настройки команды может только менеджер' });
      return;
    }

    const { team } = ctx;
    if (req.body?.name !== undefined) {
      const name = cleanString(req.body.name, 40);
      if (name.length < 2) {
        res.status(400).json({ error: 'Название должно содержать минимум 2 символа' });
        return;
      }
      team.name = name;
    }

    if (req.body?.tag !== undefined) {
      const tag = normalizeTag(req.body.tag);
      if (tag.length < 2) {
        res.status(400).json({ error: 'Тег должен содержать 2–8 символов' });
        return;
      }
      team.tag = tag;
    }

    if (req.body?.logoUrl !== undefined) {
      const logoUrl = sanitizeLogoUrl(req.body.logoUrl);
      if (req.body.logoUrl && logoUrl === null) {
        res.status(400).json({ error: 'Некорректный формат или размер логотипа' });
        return;
      }
      team.logoUrl = logoUrl;
    }

    if (req.body?.brandColor !== undefined) {
      const nextColor = sanitizeHexColor(req.body.brandColor);
      if (nextColor === undefined) {
        res.status(400).json({ error: 'Некорректный HEX-цвет бренда' });
        return;
      }
      team.brandColor = nextColor;
    }

    if (req.body?.brandColorSecondary !== undefined) {
      const nextSec = sanitizeHexColor(req.body.brandColorSecondary);
      if (nextSec === undefined) {
        res.status(400).json({ error: 'Некорректный дополнительный HEX-цвет' });
        return;
      }
      team.brandColorSecondary = nextSec;
    }

    if (req.body?.bannerUrl !== undefined) {
      const nextBanner = sanitizeMediaUrl(req.body.bannerUrl, 700_000);
      if (req.body.bannerUrl && nextBanner === undefined) {
        res.status(400).json({
          error: 'Некорректный баннер (PNG/JPEG/WebP до ~500 КБ или https:// ссылка)',
        });
        return;
      }
      team.bannerUrl = nextBanner ?? null;
    }

    if (req.body?.backgroundUrl !== undefined) {
      const nextBg = sanitizeMediaUrl(req.body.backgroundUrl, 700_000);
      if (req.body.backgroundUrl && nextBg === undefined) {
        res.status(400).json({
          error: 'Некорректное фоновое изображение (PNG/JPEG/WebP до ~500 КБ или https:// ссылка)',
        });
        return;
      }
      team.backgroundUrl = nextBg ?? null;
    }

    if (req.body?.gradientIntensity !== undefined) {
      if (req.body.gradientIntensity === null || req.body.gradientIntensity === '') {
        team.gradientIntensity = null;
      } else {
        const val = Number(req.body.gradientIntensity);
        if (!Number.isFinite(val) || val < 0 || val > 100) {
          res.status(400).json({ error: 'Интенсивность градиента должна быть от 0 до 100' });
          return;
        }
        team.gradientIntensity = Math.round(val);
      }
    }

    let inviteEnabledChanged: boolean | null = null;
    if (typeof req.body?.inviteEnabled === 'boolean' && req.body.inviteEnabled !== team.inviteEnabled) {
      team.inviteEnabled = req.body.inviteEnabled;
      inviteEnabledChanged = req.body.inviteEnabled;
    }

    if (req.body?.telegramGroupId !== undefined) {
      const groupId = cleanString(req.body.telegramGroupId, 40);
      if (!groupId) {
        team.telegramGroupId = null;
        team.telegramGroupTitle = null;
        team.telegramGroupLinkedAt = null;
      } else {
        if (!/^-?\d{5,20}$/.test(groupId)) {
          res.status(400).json({
            error: 'ID Telegram-группы должен быть числом (например, -1001234567890)',
          });
          return;
        }
        team.telegramGroupId = groupId;
        team.telegramGroupTitle =
          cleanString(req.body?.telegramGroupTitle, 80) || team.telegramGroupTitle || null;
        team.telegramGroupLinkedAt = new Date().toISOString();
      }
    } else if (req.body?.telegramGroupTitle !== undefined && team.telegramGroupId) {
      team.telegramGroupTitle = cleanString(req.body.telegramGroupTitle, 80) || null;
    }

    const onlyInviteToggled =
      inviteEnabledChanged !== null &&
      req.body?.name === undefined &&
      req.body?.tag === undefined &&
      req.body?.logoUrl === undefined &&
      req.body?.brandColor === undefined &&
      req.body?.brandColorSecondary === undefined &&
      req.body?.bannerUrl === undefined &&
      req.body?.backgroundUrl === undefined &&
      req.body?.gradientIntensity === undefined &&
      req.body?.telegramGroupId === undefined &&
      req.body?.telegramGroupTitle === undefined;

    if (onlyInviteToggled) {
      appendActivity(
        team,
        'settings',
        inviteEnabledChanged
          ? 'Приглашения по коду включены'
          : 'Приглашения по коду отключены',
        ctx.member.nick
      );
    } else {
      appendActivity(team, 'settings', 'Обновлён профиль команды', ctx.member.nick);
    }
    team.updatedAt = new Date().toISOString();
    await saveDb();

    res.json({
      team: buildTeamClientView(team, ctx.member),
      teams: getTeamsForUser(ctx.user),
    });
  });

  app.post(
    '/api/teams/:teamId/invite/rotate',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageTeam(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Только менеджер может обновлять ссылку-приглашение' });
        return;
      }
      ctx.team.inviteCode = generateUniqueInviteCode();
      ctx.team.updatedAt = new Date().toISOString();
      appendActivity(ctx.team, 'settings', 'Создан новый код приглашения', ctx.member.nick);
      await saveDb();
      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  app.patch(
    '/api/teams/:teamId/stats',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Недостаточно прав для изменения статистики' });
        return;
      }

      const wins = Number(req.body?.wins);
      const losses = Number(req.body?.losses);
      const streak = Number(req.body?.streak);
      if (Number.isFinite(wins) && wins >= 0 && wins <= 10000) {
        ctx.team.stats.wins = Math.floor(wins);
      }
      if (Number.isFinite(losses) && losses >= 0 && losses <= 10000) {
        ctx.team.stats.losses = Math.floor(losses);
      }
      if (Number.isFinite(streak) && streak >= -100 && streak <= 100) {
        ctx.team.stats.streak = Math.floor(streak);
      }
      if (req.body?.tournamentNote !== undefined) {
        ctx.team.stats.tournamentNote = cleanString(req.body.tournamentNote, 80);
      }

      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();
      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  // ---------------------------------------------------------------------------
  // Members & Roles
  // ---------------------------------------------------------------------------
  app.post(
    '/api/teams/:teamId/profile',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      const nick = normalizeNick(req.body?.nick, '');
      if (!nick) {
        res.status(400).json({ error: 'Укажите никнейм' });
        return;
      }
      ctx.member.nick = nick;
      if (req.body?.gameRole !== undefined) {
        ctx.member.gameRole = cleanString(req.body.gameRole, 20) || ctx.member.gameRole;
      }
      if (req.body?.steamId64 !== undefined) {
        const parsedSteam = normalizeSteamId64(req.body.steamId64);
        if (parsedSteam === undefined) {
          res.status(400).json({
            error: 'Некорректный SteamID64 (требуются 17 цифр, например 76561198000000000)',
          });
          return;
        }
        ctx.member.steamId64 = parsedSteam;
      }
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();
      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  app.post(
    '/api/teams/:teamId/members',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Недостаточно прав для добавления игроков' });
        return;
      }

      const nick = normalizeNick(req.body?.nick, '');
      if (!nick) {
        res.status(400).json({ error: 'Введите ник игрока' });
        return;
      }
      const squad = req.body?.squad === 'main' ? 'main' : 'bench';
      if (
        squad === 'main' &&
        ctx.team.members.filter((m) => m.squad === 'main').length >= ctx.team.mainRosterLimit
      ) {
        res.status(400).json({
          error: 'В основном составе уже 5 игроков. Добавьте игрока в запас или сделайте замену.',
        });
        return;
      }

      let teamRole: TeamRole = 'player';
      if (VALID_TEAM_ROLES.includes(req.body?.teamRole) && canManageTeam(ctx.member.teamRole)) {
        teamRole = req.body.teamRole;
      }

      const rawSteamId = normalizeSteamId64(req.body?.steamId64);
      if (req.body?.steamId64 !== undefined && req.body?.steamId64 !== '' && rawSteamId === undefined) {
        res.status(400).json({
          error: 'Некорректный SteamID64 (требуются 17 цифр, например 76561198000000000)',
        });
        return;
      }

      const rawTgId = Number(req.body?.telegramId);
      const member: TeamMember = {
        id: generateEntityId('mem'),
        userId: null,
        telegramId: Number.isFinite(rawTgId) && rawTgId > 0 ? Math.floor(rawTgId) : null,
        telegramUsername: cleanString(req.body?.telegramUsername, 40).replace(/^@/, '') || null,
        steamId64: rawSteamId ?? null,
        nick,
        gameRole: cleanString(req.body?.gameRole, 20) || 'Флекс',
        teamRole,
        squad,
        source: 'manual',
        joinedAt: new Date().toISOString(),
      };

      ctx.team.members.push(member);
      for (const match of ctx.team.matches) {
        match.responses[member.id] = 'pending';
      }
      appendActivity(
        ctx.team,
        'roster',
        `Добавлен игрок ${member.nick} (${squad === 'main' ? 'основа' : 'запас'})`,
        ctx.member.nick
      );
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();

      res.status(201).json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  app.post(
    '/api/teams/:teamId/members/swap',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Недостаточно прав для проведения замены' });
        return;
      }

      const mainPlayerId = String(req.body?.mainPlayerId ?? '');
      const benchPlayerId = String(req.body?.benchPlayerId ?? '');
      const mainMember = ctx.team.members.find((m) => m.id === mainPlayerId && m.squad === 'main');
      const benchMember = ctx.team.members.find((m) => m.id === benchPlayerId && m.squad === 'bench');

      if (!mainMember || !benchMember) {
        res.status(400).json({ error: 'Выберите игрока из основы и игрока из запаса' });
        return;
      }

      mainMember.squad = 'bench';
      benchMember.squad = 'main';
      appendActivity(
        ctx.team,
        'roster',
        `Замена: ${benchMember.nick} → основа, ${mainMember.nick} → запас`,
        ctx.member.nick
      );
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();

      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  app.patch(
    '/api/teams/:teamId/members/:memberId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;

      const target = ctx.team.members.find((m) => m.id === req.params.memberId);
      if (!target) {
        res.status(404).json({ error: 'Участник не найден' });
        return;
      }

      const isSelf = target.id === ctx.member.id;
      if (!isSelf && !canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Недостаточно прав' });
        return;
      }

      if (req.body?.nick !== undefined) {
        const nick = normalizeNick(req.body.nick, '');
        if (!nick) {
          res.status(400).json({ error: 'Некорректный ник' });
          return;
        }
        target.nick = nick;
      }

      if (req.body?.gameRole !== undefined) {
        target.gameRole = cleanString(req.body.gameRole, 20) || target.gameRole;
      }

      if (req.body?.steamId64 !== undefined) {
        const parsedSteam = normalizeSteamId64(req.body.steamId64);
        if (parsedSteam === undefined) {
          res.status(400).json({
            error: 'Некорректный SteamID64 (требуются 17 цифр, например 76561198000000000)',
          });
          return;
        }
        const prevSteam = target.steamId64 ?? null;
        target.steamId64 = parsedSteam;
        if (prevSteam !== parsedSteam) {
          appendActivity(
            ctx.team,
            'roster',
            parsedSteam
              ? `Привязан SteamID64 для ${target.nick}`
              : `Отвязан SteamID64 у ${target.nick}`,
            ctx.member.nick
          );
        }
      }

      if (req.body?.squad === 'main' || req.body?.squad === 'bench') {
        if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
          res.status(403).json({ error: 'Переводить между основой и запасом могут менеджер, тренер или капитан' });
          return;
        }
        if (
          req.body.squad === 'main' &&
          target.squad !== 'main' &&
          ctx.team.members.filter((m) => m.squad === 'main').length >= ctx.team.mainRosterLimit
        ) {
          res.status(400).json({ error: 'Основной состав уже заполнен (5/5). Используйте замену.' });
          return;
        }
        target.squad = req.body.squad;
      }

      if (req.body?.teamRole !== undefined) {
        if (!canManageTeam(ctx.member.teamRole)) {
          res.status(403).json({ error: 'Назначать роли может только менеджер' });
          return;
        }
        if (!VALID_TEAM_ROLES.includes(req.body.teamRole)) {
          res.status(400).json({ error: 'Недопустимая роль' });
          return;
        }
        if (
          target.teamRole === 'manager' &&
          req.body.teamRole !== 'manager' &&
          countManagers(ctx.team) <= 1
        ) {
          res.status(400).json({ error: 'В команде должен остаться хотя бы один менеджер' });
          return;
        }
        target.teamRole = req.body.teamRole;
      }

      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();

      res.json({
        team: buildTeamClientView(ctx.team, ctx.member),
        teams: getTeamsForUser(ctx.user),
      });
    }
  );

  // ---------------------------------------------------------------------------
  // Leetify Public CS API Proxy (server-side key, caching, rate limiting)
  // ---------------------------------------------------------------------------
  app.get(
    '/api/teams/:teamId/leetify',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;

      res.setHeader('Cache-Control', 'private, no-store');

      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      if (forceRefresh) {
        const limit = checkUserRateLimit(`leetify:${ctx.user.id}`);
        if (!limit.allowed) {
          res.setHeader('Retry-After', String(limit.retryAfterSec));
          res.status(429).json({
            error: `Слишком частые запросы обновления. Повторите через ${limit.retryAfterSec} сек.`,
            retryAfterSec: limit.retryAfterSec,
          });
          return;
        }
      }

      const players = await getTeamLeetifySummaries(
        ctx.team.members.map((m) => ({ id: m.id, steamId64: m.steamId64 ?? null })),
        { forceRefresh }
      );

      res.json({
        configured: isLeetifyConfigured(),
        players,
        fetchedAt: new Date().toISOString(),
      });
    }
  );

  app.get(
    '/api/teams/:teamId/members/:memberId/leetify',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;

      res.setHeader('Cache-Control', 'private, no-store');

      const target = ctx.team.members.find((m) => m.id === req.params.memberId);
      if (!target) {
        res.status(404).json({ error: 'Участник не найден' });
        return;
      }

      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      if (forceRefresh) {
        const limit = checkUserRateLimit(`leetify:${ctx.user.id}`);
        if (!limit.allowed) {
          res.setHeader('Retry-After', String(limit.retryAfterSec));
          res.status(429).json({
            error: `Слишком частые запросы обновления. Повторите через ${limit.retryAfterSec} сек.`,
            retryAfterSec: limit.retryAfterSec,
          });
          return;
        }
      }

      const player = await getPlayerLeetifyDetail(target.id, target.steamId64 ?? null, {
        forceRefresh,
      });

      res.json({ player });
    }
  );

  app.delete(
    '/api/teams/:teamId/members/:memberId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageTeam(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Удалять участников может только менеджер' });
        return;
      }

      const target = ctx.team.members.find((m) => m.id === req.params.memberId);
      if (!target) {
        res.status(404).json({ error: 'Участник не найден' });
        return;
      }
      if (target.teamRole === 'manager' && countManagers(ctx.team) <= 1) {
        res.status(400).json({ error: 'Нельзя удалить единственного менеджера команды' });
        return;
      }

      ctx.team.members = ctx.team.members.filter((m) => m.id !== target.id);
      for (const match of ctx.team.matches) {
        delete match.responses[target.id];
      }
      if (Array.isArray(ctx.team.tasks)) {
        for (const task of ctx.team.tasks) {
          if (task.assigneeMemberId === target.id) {
            task.assigneeMemberId = null;
          }
        }
      }
      appendActivity(ctx.team, 'roster', `Удалён участник ${target.nick}`, ctx.member.nick);
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();

      res.json({
        team: buildTeamClientView(ctx.team, ctx.member),
        teams: getTeamsForUser(ctx.user),
      });
    }
  );

  // ---------------------------------------------------------------------------
  // Matches & RSVP
  // ---------------------------------------------------------------------------
  app.post(
    '/api/teams/:teamId/matches',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Добавлять матчи могут менеджер, тренер или капитан' });
        return;
      }

      const opponent = cleanString(req.body?.opponent, 60);
      if (!opponent) {
        res.status(400).json({ error: 'Укажите название соперника' });
        return;
      }
      const dateISO = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.dateISO ?? ''))
        ? String(req.body.dateISO)
        : todayISO();
      const time = /^\d{2}:\d{2}$/.test(String(req.body?.time ?? ''))
        ? String(req.body.time)
        : '20:00';
      const format: MatchFormat = VALID_MATCH_FORMATS.includes(req.body?.format)
        ? req.body.format
        : 'BO3';
      const type: MatchType = VALID_MATCH_TYPES.includes(req.body?.type)
        ? req.body.type
        : 'prac';
      const mapLabel = cleanString(req.body?.mapLabel, 80) || 'Уточняется';

      const responses: Record<string, RsvpStatus> = {};
      for (const m of ctx.team.members) {
        responses[m.id] = m.id === ctx.member.id ? 'ready' : 'pending';
      }

      const opponentLogoUrl = sanitizeMediaUrl(req.body?.opponentLogoUrl, 280_000) ?? null;
      const notes = cleanString(req.body?.notes, 500);

      const match: MatchItem = {
        id: generateEntityId('m'),
        opponent,
        dateISO,
        time,
        format,
        type,
        mapLabel,
        status: 'upcoming',
        ourScore: null,
        opponentScore: null,
        result: null,
        playedMaps: [],
        opponentLogoUrl,
        notes,
        responses,
      };

      ctx.team.matches.unshift(match);
      appendActivity(
        ctx.team,
        'match',
        `Запланирован матч против ${opponent} (${dateISO})`,
        ctx.member.nick
      );
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();

      res.status(201).json({
        team: buildTeamClientView(ctx.team, ctx.member),
        teams: getTeamsForUser(ctx.user),
      });
    }
  );

  app.patch(
    '/api/teams/:teamId/matches/:matchId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Изменять матчи могут менеджер, тренер или капитан' });
        return;
      }

      const match = ctx.team.matches.find((m) => m.id === req.params.matchId);
      if (!match) {
        res.status(404).json({ error: 'Матч не найден' });
        return;
      }

      if (req.body?.opponent !== undefined) {
        const opponent = cleanString(req.body.opponent, 60);
        if (!opponent) {
          res.status(400).json({ error: 'Укажите название соперника' });
          return;
        }
        match.opponent = opponent;
      }
      if (req.body?.dateISO !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.dateISO))) {
        match.dateISO = String(req.body.dateISO);
      }
      if (req.body?.time !== undefined && /^\d{2}:\d{2}$/.test(String(req.body.time))) {
        match.time = String(req.body.time);
      }
      if (req.body?.format !== undefined && VALID_MATCH_FORMATS.includes(req.body.format)) {
        match.format = req.body.format;
      }
      if (req.body?.type !== undefined && VALID_MATCH_TYPES.includes(req.body.type)) {
        match.type = req.body.type;
      }
      if (req.body?.mapLabel !== undefined) {
        match.mapLabel = cleanString(req.body.mapLabel, 80) || 'Уточняется';
      }

      if (req.body?.status !== undefined) {
        if (!VALID_MATCH_STATUSES.includes(req.body.status)) {
          res.status(400).json({ error: 'Недопустимый статус матча' });
          return;
        }
        match.status = req.body.status;
      }

      if (req.body?.ourScore !== undefined) {
        if (req.body.ourScore === null || req.body.ourScore === '') {
          match.ourScore = null;
        } else {
          const n = Number(req.body.ourScore);
          if (Number.isFinite(n) && n >= 0 && n <= 99) {
            match.ourScore = Math.floor(n);
          }
        }
      }

      if (req.body?.opponentScore !== undefined) {
        if (req.body.opponentScore === null || req.body.opponentScore === '') {
          match.opponentScore = null;
        } else {
          const n = Number(req.body.opponentScore);
          if (Number.isFinite(n) && n >= 0 && n <= 99) {
            match.opponentScore = Math.floor(n);
          }
        }
      }

      if (req.body?.result !== undefined) {
        if (req.body.result === null || req.body.result === '') {
          match.result = null;
        } else if (VALID_MATCH_RESULTS.includes(req.body.result)) {
          match.result = req.body.result;
        } else {
          res.status(400).json({ error: 'Недопустимый результат матча' });
          return;
        }
      }

      if (req.body?.playedMaps !== undefined) {
        if (!Array.isArray(req.body.playedMaps)) {
          res.status(400).json({ error: 'playedMaps должен быть массивом' });
          return;
        }
        const cleanedMaps: PlayedMapResult[] = [];
        for (const item of req.body.playedMaps.slice(0, 5)) {
          const mapId = item?.mapId as CS2MapId;
          if (!VALID_MAP_IDS.includes(mapId)) continue;
          const ourScore = Number(item?.ourScore);
          const opponentScore = Number(item?.opponentScore);
          if (!Number.isFinite(ourScore) || !Number.isFinite(opponentScore)) continue;
          cleanedMaps.push({
            mapId,
            ourScore: Math.max(0, Math.min(99, Math.floor(ourScore))),
            opponentScore: Math.max(0, Math.min(99, Math.floor(opponentScore))),
          });
        }
        match.playedMaps = cleanedMaps;
      }

      if (req.body?.opponentLogoUrl !== undefined) {
        const nextOppLogo = sanitizeMediaUrl(req.body.opponentLogoUrl, 280_000);
        if (req.body.opponentLogoUrl && nextOppLogo === undefined) {
          res.status(400).json({ error: 'Некорректный логотип соперника' });
          return;
        }
        match.opponentLogoUrl = nextOppLogo ?? null;
      }

      if (req.body?.notes !== undefined) {
        match.notes = cleanString(req.body.notes, 500);
      }

      const resultLabel =
        match.status === 'completed'
          ? `Результат vs ${match.opponent}${
              match.ourScore != null && match.opponentScore != null
                ? ` (${match.ourScore}:${match.opponentScore})`
                : ''
            }`
          : `Обновлён матч vs ${match.opponent}`;
      appendActivity(ctx.team, 'match', resultLabel, ctx.member.nick);

      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();

      res.json({
        team: buildTeamClientView(ctx.team, ctx.member),
        teams: getTeamsForUser(ctx.user),
      });
    }
  );

  app.delete(
    '/api/teams/:teamId/matches/:matchId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Удалять матчи могут менеджер, тренер или капитан' });
        return;
      }

      const removed = ctx.team.matches.find((m) => m.id === req.params.matchId);
      ctx.team.matches = ctx.team.matches.filter((m) => m.id !== req.params.matchId);
      if (removed) {
        appendActivity(ctx.team, 'match', `Удалён матч vs ${removed.opponent}`, ctx.member.nick);
      }
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();

      res.json({
        team: buildTeamClientView(ctx.team, ctx.member),
        teams: getTeamsForUser(ctx.user),
      });
    }
  );

  app.post(
    '/api/teams/:teamId/matches/:matchId/rsvp',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;

      const match = ctx.team.matches.find((m) => m.id === req.params.matchId);
      if (!match) {
        res.status(404).json({ error: 'Матч не найден' });
        return;
      }

      const targetMemberId = String(req.body?.memberId ?? ctx.member.id);
      if (
        targetMemberId !== ctx.member.id &&
        !canManageMatchesAndRoster(ctx.member.teamRole)
      ) {
        res.status(403).json({ error: 'Вы можете менять только свой статус готовности' });
        return;
      }

      if (!ctx.team.members.some((m) => m.id === targetMemberId)) {
        res.status(404).json({ error: 'Участник не найден в команде' });
        return;
      }

      const status = req.body?.status;
      if (!VALID_RSVP.includes(status)) {
        res.status(400).json({ error: 'Недопустимый статус ответа' });
        return;
      }

      match.responses[targetMemberId] = status;
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();

      res.json({
        team: buildTeamClientView(ctx.team, ctx.member),
        teams: getTeamsForUser(ctx.user),
      });
    }
  );

  // ---------------------------------------------------------------------------
  // Maps veto
  // ---------------------------------------------------------------------------
  app.patch(
    '/api/teams/:teamId/maps/:mapId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Редактировать маппул могут менеджер, тренер или капитан' });
        return;
      }

      const mapId = req.params.mapId as CS2MapId;
      const entry = ctx.team.maps.find((m) => m.id === mapId);
      if (!entry) {
        res.status(404).json({ error: 'Карта не найдена' });
        return;
      }

      if (req.body?.status !== undefined) {
        if (!VALID_MAP_STATUS.includes(req.body.status)) {
          res.status(400).json({ error: 'Недопустимый статус карты' });
          return;
        }
        entry.status = req.body.status;
      }
      if (req.body?.note !== undefined) {
        entry.note = cleanString(req.body.note, 200);
      }

      appendActivity(
        ctx.team,
        'map',
        `Маппул: ${entry.name} → ${
          entry.status === 'play' ? 'играем' : entry.status === 'ban' ? 'бан' : 'не выбрано'
        }`,
        ctx.member.nick
      );
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();
      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  app.post(
    '/api/teams/:teamId/maps/reset',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Сбрасывать маппул могут менеджер, тренер или капитан' });
        return;
      }

      ctx.team.maps = ctx.team.maps.map((m) => ({ ...m, status: 'none' }));
      appendActivity(ctx.team, 'map', 'Статусы маппула сброшены', ctx.member.nick);
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();
      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  // ---------------------------------------------------------------------------
  // Demos & Tactical Notes
  // ---------------------------------------------------------------------------
  app.post(
    '/api/teams/:teamId/demos',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;

      const title = cleanString(req.body?.title, 120);
      if (!title) {
        res.status(400).json({ error: 'Введите название заметки' });
        return;
      }

      const url = sanitizeExternalUrl(req.body?.url);
      if (url === null) {
        res.status(400).json({ error: 'Некорректная ссылка' });
        return;
      }

      const mapVal = VALID_MAP_IDS.includes(req.body?.map) ? (req.body.map as CS2MapId) : '';
      const demo: DemoNote = {
        id: generateEntityId('d'),
        title,
        url,
        map: mapVal,
        body: cleanString(req.body?.body, 2000),
        pinned: Boolean(req.body?.pinned),
        authorUserId: ctx.user.id,
        authorNick: ctx.member.nick,
        createdAt: todayISO(),
      };

      ctx.team.demos.unshift(demo);
      appendActivity(
        ctx.team,
        'demo',
        `Добавлена ${url ? 'демка' : 'заметка'}: ${title}`,
        ctx.member.nick
      );
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();
      res.status(201).json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  app.patch(
    '/api/teams/:teamId/demos/:demoId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;

      const demo = ctx.team.demos.find((d) => d.id === req.params.demoId);
      if (!demo) {
        res.status(404).json({ error: 'Заметка не найдена' });
        return;
      }

      const isAuthor = demo.authorUserId && demo.authorUserId === ctx.user.id;
      if (!isAuthor && !canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Недостаточно прав для редактирования заметки' });
        return;
      }

      if (req.body?.title !== undefined) {
        const title = cleanString(req.body.title, 120);
        if (!title) {
          res.status(400).json({ error: 'Введите название заметки' });
          return;
        }
        demo.title = title;
      }
      if (req.body?.url !== undefined) {
        const url = sanitizeExternalUrl(req.body.url);
        if (url === null) {
          res.status(400).json({ error: 'Некорректная ссылка' });
          return;
        }
        demo.url = url;
      }
      if (req.body?.map !== undefined) {
        demo.map = VALID_MAP_IDS.includes(req.body.map) ? (req.body.map as CS2MapId) : '';
      }
      if (req.body?.body !== undefined) {
        demo.body = cleanString(req.body.body, 2000);
      }
      if (typeof req.body?.pinned === 'boolean') {
        demo.pinned = req.body.pinned;
      }

      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();
      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  app.delete(
    '/api/teams/:teamId/demos/:demoId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;

      const demo = ctx.team.demos.find((d) => d.id === req.params.demoId);
      if (!demo) {
        res.status(404).json({ error: 'Заметка не найдена' });
        return;
      }

      const isAuthor = demo.authorUserId && demo.authorUserId === ctx.user.id;
      if (!isAuthor && !canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({ error: 'Недостаточно прав для удаления заметки' });
        return;
      }

      ctx.team.demos = ctx.team.demos.filter((d) => d.id !== demo.id);
      appendActivity(ctx.team, 'demo', `Удалена запись: ${demo.title}`, ctx.member.nick);
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();
      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  // ---------------------------------------------------------------------------
  // Customizable Dashboard Layout (per-team, manager only)
  // ---------------------------------------------------------------------------
  app.put(
    '/api/teams/:teamId/dashboard-layout',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageTeam(ctx.member.teamRole)) {
        res.status(403).json({
          error: 'Сохранять конфигурацию главной страницы может только менеджер',
        });
        return;
      }

      const rawLayout = req.body?.layout;
      if (!Array.isArray(rawLayout)) {
        res.status(400).json({ error: 'layout должен быть массивом виджетов' });
        return;
      }

      const seen = new Set<DashboardWidgetId>();
      const cleaned: DashboardWidgetConfig[] = [];
      for (const item of rawLayout) {
        const id = item?.id as DashboardWidgetId;
        if (!VALID_WIDGET_IDS.includes(id) || seen.has(id)) continue;
        seen.add(id);
        const size: DashboardWidgetSize = VALID_WIDGET_SIZES.includes(item?.size)
          ? item.size
          : 'md';
        cleaned.push({
          id,
          size,
          visible: typeof item?.visible === 'boolean' ? item.visible : true,
        });
      }

      ctx.team.dashboardLayout = cleaned;
      appendActivity(
        ctx.team,
        'settings',
        'Обновлён макет главной страницы',
        ctx.member.nick
      );
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();
      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  // ---------------------------------------------------------------------------
  // Team Tasks Board
  // ---------------------------------------------------------------------------
  app.post(
    '/api/teams/:teamId/tasks',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({
          error: 'Создавать задачи могут менеджер, тренер или капитан',
        });
        return;
      }

      const title = cleanString(req.body?.title, 120);
      if (!title) {
        res.status(400).json({ error: 'Укажите название задачи' });
        return;
      }

      const description = cleanString(req.body?.description, 600);
      const category: TaskCategory = VALID_TASK_CATEGORIES.includes(req.body?.category)
        ? req.body.category
        : 'general';
      const status: TaskStatus = VALID_TASK_STATUSES.includes(req.body?.status)
        ? req.body.status
        : 'todo';

      let assigneeMemberId: string | null = null;
      if (req.body?.assigneeMemberId) {
        const cand = String(req.body.assigneeMemberId);
        if (ctx.team.members.some((m) => m.id === cand)) {
          assigneeMemberId = cand;
        }
      }

      const rawDue = String(req.body?.dueDateISO ?? '').trim();
      const dueDateISO = /^\d{4}-\d{2}-\d{2}$/.test(rawDue) ? rawDue : null;
      const now = new Date().toISOString();

      const task: TeamTask = {
        id: generateEntityId('tsk'),
        title,
        description,
        category,
        assigneeMemberId,
        dueDateISO,
        status,
        createdByMemberId: ctx.member.id,
        createdAt: now,
        updatedAt: now,
      };

      const existing = Array.isArray(ctx.team.tasks) ? ctx.team.tasks : [];
      ctx.team.tasks = [task, ...existing].slice(0, 100);
      appendActivity(ctx.team, 'task', `Новая задача: ${title}`, ctx.member.nick);
      ctx.team.updatedAt = now;
      await saveDb();

      res.status(201).json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  app.patch(
    '/api/teams/:teamId/tasks/:taskId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;

      const list = Array.isArray(ctx.team.tasks) ? ctx.team.tasks : [];
      const task = list.find((t) => t.id === req.params.taskId);
      if (!task) {
        res.status(404).json({ error: 'Задача не найдена' });
        return;
      }

      const isStaff = canManageMatchesAndRoster(ctx.member.teamRole);
      const isAssignee =
        task.assigneeMemberId === null || task.assigneeMemberId === ctx.member.id;

      if (!isStaff && !isAssignee) {
        res.status(403).json({
          error: 'Вы можете менять статус только своих или общих задач',
        });
        return;
      }

      if (
        !isStaff &&
        (req.body?.title !== undefined ||
          req.body?.description !== undefined ||
          req.body?.category !== undefined ||
          req.body?.assigneeMemberId !== undefined ||
          req.body?.dueDateISO !== undefined)
      ) {
        res.status(403).json({
          error: 'Редактировать поля задачи могут только менеджер, тренер или капитан',
        });
        return;
      }

      if (isStaff) {
        if (req.body?.title !== undefined) {
          const title = cleanString(req.body.title, 120);
          if (!title) {
            res.status(400).json({ error: 'Укажите название задачи' });
            return;
          }
          task.title = title;
        }
        if (req.body?.description !== undefined) {
          task.description = cleanString(req.body.description, 600);
        }
        if (req.body?.category !== undefined && VALID_TASK_CATEGORIES.includes(req.body.category)) {
          task.category = req.body.category;
        }
        if (req.body?.assigneeMemberId !== undefined) {
          if (!req.body.assigneeMemberId) {
            task.assigneeMemberId = null;
          } else {
            const cand = String(req.body.assigneeMemberId);
            if (ctx.team.members.some((m) => m.id === cand)) {
              task.assigneeMemberId = cand;
            }
          }
        }
        if (req.body?.dueDateISO !== undefined) {
          const rawDue = String(req.body.dueDateISO ?? '').trim();
          task.dueDateISO = /^\d{4}-\d{2}-\d{2}$/.test(rawDue) ? rawDue : null;
        }
      }

      const prevStatus = task.status;
      if (req.body?.status !== undefined) {
        if (!VALID_TASK_STATUSES.includes(req.body.status)) {
          res.status(400).json({ error: 'Недопустимый статус задачи' });
          return;
        }
        task.status = req.body.status;
      }

      task.updatedAt = new Date().toISOString();
      if (prevStatus !== task.status && task.status === 'done') {
        appendActivity(ctx.team, 'task', `Выполнена задача: ${task.title}`, ctx.member.nick);
      }
      ctx.team.updatedAt = task.updatedAt;
      await saveDb();

      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  app.delete(
    '/api/teams/:teamId/tasks/:taskId',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const ctx = resolveTeamAccess(req, res);
      if (!ctx) return;
      if (!canManageMatchesAndRoster(ctx.member.teamRole)) {
        res.status(403).json({
          error: 'Удалять задачи могут менеджер, тренер или капитан',
        });
        return;
      }

      const list = Array.isArray(ctx.team.tasks) ? ctx.team.tasks : [];
      const target = list.find((t) => t.id === req.params.taskId);
      if (!target) {
        res.status(404).json({ error: 'Задача не найдена' });
        return;
      }

      ctx.team.tasks = list.filter((t) => t.id !== target.id);
      appendActivity(ctx.team, 'task', `Удалена задача: ${target.title}`, ctx.member.nick);
      ctx.team.updatedAt = new Date().toISOString();
      await saveDb();

      res.json({ team: buildTeamClientView(ctx.team, ctx.member) });
    }
  );

  // ---------------------------------------------------------------------------
  // External Python Bot Integration API (/api/bot/*)
  // Requires X-Bot-Api-Key matching BOT_API_KEY env variable
  // ---------------------------------------------------------------------------
  app.get('/api/bot/health', requireBotApiKey, (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get(
    '/api/bot/teams/by-group/:telegramGroupId',
    requireBotApiKey,
    (req: Request, res: Response) => {
      const groupId = String(req.params.telegramGroupId ?? '').trim();
      const db = getDb();
      const team = Object.values(db.teams).find((t) => t.telegramGroupId === groupId);
      if (!team) {
        res.status(404).json({ error: 'Команда для этой Telegram-группы не найдена' });
        return;
      }
      res.json({
        team: {
          id: team.id,
          name: team.name,
          tag: team.tag,
          inviteCode: team.inviteCode,
          inviteEnabled: team.inviteEnabled,
          telegramGroupId: team.telegramGroupId,
          telegramGroupTitle: team.telegramGroupTitle,
          membersCount: team.members.length,
        },
      });
    }
  );

  app.get(
    '/api/bot/teams/:teamId/summary',
    requireBotApiKey,
    (req: Request, res: Response) => {
      const db = getDb();
      const team = db.teams[String(req.params.teamId ?? '')];
      if (!team) {
        res.status(404).json({ error: 'Команда не найдена' });
        return;
      }
      res.json({
        id: team.id,
        name: team.name,
        tag: team.tag,
        inviteCode: team.inviteCode,
        telegramGroupId: team.telegramGroupId,
        telegramGroupTitle: team.telegramGroupTitle,
        stats: team.stats,
        members: team.members,
        matches: team.matches,
      });
    }
  );

  app.post(
    '/api/bot/teams/:teamId/link-group',
    requireBotApiKey,
    async (req: Request, res: Response) => {
      const db = getDb();
      const team = db.teams[String(req.params.teamId ?? '')];
      if (!team) {
        res.status(404).json({ error: 'Команда не найдена' });
        return;
      }
      const groupId = cleanString(req.body?.telegramGroupId, 40);
      if (!groupId || !/^-?\d{5,20}$/.test(groupId)) {
        res.status(400).json({ error: 'Некорректный telegramGroupId' });
        return;
      }
      team.telegramGroupId = groupId;
      team.telegramGroupTitle = cleanString(req.body?.telegramGroupTitle, 80) || null;
      team.telegramGroupLinkedAt = new Date().toISOString();
      team.updatedAt = team.telegramGroupLinkedAt;
      await saveDb();

      res.json({
        ok: true,
        teamId: team.id,
        telegramGroupId: team.telegramGroupId,
        telegramGroupTitle: team.telegramGroupTitle,
      });
    }
  );

  /**
   * Registers/updates explicitly consenting players known by bot.py
   * (e.g., users who ran /register or clicked the Join button).
   * Does NOT fabricate hidden Telegram group members.
   */
  app.post(
    '/api/bot/teams/:teamId/members/sync',
    requireBotApiKey,
    async (req: Request, res: Response) => {
      const db = getDb();
      const team = db.teams[String(req.params.teamId ?? '')];
      if (!team) {
        res.status(404).json({ error: 'Команда не найдена' });
        return;
      }

      const incomingList = Array.isArray(req.body?.members)
        ? req.body.members
        : req.body?.telegramId
          ? [req.body]
          : [];

      if (incomingList.length === 0 || incomingList.length > 50) {
        res.status(400).json({ error: 'Передайте от 1 до 50 участников в поле members' });
        return;
      }

      const synced: TeamMember[] = [];
      const now = new Date().toISOString();

      for (const raw of incomingList) {
        const tgId = Number(raw?.telegramId);
        if (!Number.isFinite(tgId) || tgId <= 0) continue;

        const userId = `tg-${Math.floor(tgId)}`;
        const username = cleanString(raw?.username, 40).replace(/^@/, '') || null;
        const firstName = cleanString(raw?.firstName, 40) || username || `User ${tgId}`;
        const nick = normalizeNick(raw?.nick || username || firstName);

        if (!db.users[userId]) {
          db.users[userId] = {
            id: userId,
            telegramId: Math.floor(tgId),
            username,
            firstName,
            lastName: cleanString(raw?.lastName, 40) || null,
            photoUrl: null,
            isPreviewUser: false,
            createdAt: now,
            updatedAt: now,
          };
        } else {
          db.users[userId].username = username ?? db.users[userId].username;
          db.users[userId].firstName = firstName;
          db.users[userId].updatedAt = now;
        }

        let member = team.members.find(
          (m) => m.telegramId === Math.floor(tgId) || m.userId === userId
        );

        if (member) {
          member.userId = userId;
          member.telegramId = Math.floor(tgId);
          member.telegramUsername = username ?? member.telegramUsername;
          if (raw?.nick) member.nick = nick;
          if (raw?.gameRole) member.gameRole = cleanString(raw.gameRole, 20);
        } else {
          const mainCount = team.members.filter((m) => m.squad === 'main').length;
          const requestedSquad =
            raw?.squad === 'main' && mainCount < team.mainRosterLimit ? 'main' : 'bench';
          member = {
            id: generateEntityId('mem'),
            userId,
            telegramId: Math.floor(tgId),
            telegramUsername: username,
            nick,
            gameRole: cleanString(raw?.gameRole, 20) || 'Флекс',
            teamRole: VALID_TEAM_ROLES.includes(raw?.teamRole) ? raw.teamRole : 'player',
            squad: mainCount < team.mainRosterLimit && raw?.squad !== 'bench' ? 'main' : requestedSquad,
            source: 'telegram_bot',
            joinedAt: now,
          };
          team.members.push(member);
          for (const match of team.matches) {
            match.responses[member.id] = 'pending';
          }
        }
        synced.push(member);
      }

      team.updatedAt = now;
      await saveDb();

      res.json({
        ok: true,
        syncedCount: synced.length,
        synced,
      });
    }
  );

  app.post(
    '/api/bot/teams/:teamId/matches/:matchId/rsvp',
    requireBotApiKey,
    async (req: Request, res: Response) => {
      const db = getDb();
      const team = db.teams[String(req.params.teamId ?? '')];
      if (!team) {
        res.status(404).json({ error: 'Команда не найдена' });
        return;
      }
      const match = team.matches.find((m) => m.id === req.params.matchId);
      if (!match) {
        res.status(404).json({ error: 'Матч не найден' });
        return;
      }
      const tgId = Number(req.body?.telegramId);
      const status = req.body?.status;
      if (!Number.isFinite(tgId) || tgId <= 0 || !VALID_RSVP.includes(status)) {
        res.status(400).json({ error: 'Требуются корректные telegramId и status' });
        return;
      }

      const member = team.members.find((m) => m.telegramId === Math.floor(tgId));
      if (!member) {
        res.status(404).json({ error: 'Игрок с таким telegramId не зарегистрирован в команде' });
        return;
      }

      match.responses[member.id] = status;
      team.updatedAt = new Date().toISOString();
      await saveDb();

      res.json({
        ok: true,
        matchId: match.id,
        memberId: member.id,
        nick: member.nick,
        status,
      });
    }
  );

  app.get(
    '/api/bot/teams/:teamId/reminders',
    requireBotApiKey,
    (req: Request, res: Response) => {
      const db = getDb();
      const team = db.teams[String(req.params.teamId ?? '')];
      if (!team) {
        res.status(404).json({ error: 'Команда не найдена' });
        return;
      }
      const matchId = typeof req.query.matchId === 'string' ? req.query.matchId : undefined;
      const reminder = formatTeamReminder(team, matchId);
      if (!reminder) {
        res.status(404).json({ error: 'Нет запланированных матчей' });
        return;
      }
      res.json(reminder);
    }
  );

  app.get(
    '/api/bot/users/:telegramId/teams',
    requireBotApiKey,
    (req: Request, res: Response) => {
      const tgId = Number(req.params.telegramId);
      if (!Number.isFinite(tgId) || tgId <= 0) {
        res.status(400).json({ error: 'Некорректный telegramId' });
        return;
      }
      const db = getDb();
      const user = db.users[`tg-${Math.floor(tgId)}`];
      if (!user) {
        res.json({ teams: [] });
        return;
      }
      res.json({ teams: getTeamsForUser(user) });
    }
  );

  // Unknown API route handler
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint не найден' });
  });

  return app;
}
