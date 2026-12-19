import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { SessionPayload } from './types.ts';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  return fromEnv && fromEnv.length >= 16 ? fromEnv : EPHEMERAL_SESSION_SECRET;
}

export function isTelegramAuthConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

export function isBotApiConfigured(): boolean {
  return Boolean(process.env.BOT_API_KEY?.trim());
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

export interface VerifiedTelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export interface VerifyInitDataResult {
  ok: true;
  user: VerifiedTelegramUser;
  startParam: string | null;
  authDate: number;
}

/**
 * Verifies Telegram WebApp initData per official Telegram spec:
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyTelegramInitData(
  initData: string
): VerifyInitDataResult | { ok: false; error: string } {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN не настроен на сервере' };
  }

  if (!initData || typeof initData !== 'string' || initData.length > 8192) {
    return { ok: false, error: 'Некорректные данные авторизации Telegram' };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) {
    return { ok: false, error: 'Отсутствует или повреждена подпись initData' };
  }

  const entries: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      entries.push(`${key}=${value}`);
    }
  });
  entries.sort();
  const dataCheckString = entries.join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  const expectedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (!timingSafeHexEqual(expectedHash, hash.toLowerCase())) {
    return { ok: false, error: 'Неверная подпись Telegram initData' };
  }

  const authDateRaw = Number(params.get('auth_date'));
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDateRaw) || authDateRaw <= 0) {
    return { ok: false, error: 'Некорректный auth_date' };
  }
  // Reject stale initData older than 24 hours (or unreasonably in the future)
  if (nowSec - authDateRaw > 86400 || authDateRaw - nowSec > 300) {
    return { ok: false, error: 'Сессия Telegram устарела, откройте приложение заново' };
  }

  const userJson = params.get('user');
  if (!userJson) {
    return { ok: false, error: 'В initData отсутствует объект user' };
  }

  try {
    const user = JSON.parse(userJson) as VerifiedTelegramUser;
    if (!user || typeof user.id !== 'number' || typeof user.first_name !== 'string') {
      return { ok: false, error: 'Некорректный формат пользователя Telegram' };
    }
    return {
      ok: true,
      user,
      startParam: params.get('start_param'),
      authDate: authDateRaw,
    };
  } catch {
    return { ok: false, error: 'Ошибка разбора user из initData' };
  }
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7 days
  };
  const body = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');

  if (!timingSafeHexEqual(expectedSig, sig)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (
      !decoded ||
      typeof decoded.userId !== 'string' ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }
    if (decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  auth?: SessionPayload;
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const header = req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = match ? match[1].trim() : '';
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Требуется авторизация' });
    return;
  }
  req.auth = payload;
  next();
}

export function requireBotApiKey(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const expected = process.env.BOT_API_KEY?.trim();
  if (!expected) {
    res.status(503).json({
      error: 'BOT_API_KEY не задан на сервере. Добавьте его в переменные окружения.',
    });
    return;
  }

  const headerKey = req.header('x-bot-api-key')?.trim() ?? '';
  const authHeader = req.header('authorization') ?? '';
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const provided = headerKey || (bearerMatch ? bearerMatch[1].trim() : '');

  if (!provided) {
    res.status(401).json({ error: 'Отсутствует ключ X-Bot-Api-Key' });
    return;
  }

  const expectedDigest = crypto.createHash('sha256').update(expected).digest('hex');
  const providedDigest = crypto.createHash('sha256').update(provided).digest('hex');

  if (!timingSafeHexEqual(expectedDigest, providedDigest)) {
    res.status(403).json({ error: 'Неверный ключ BOT_API_KEY' });
    return;
  }

  next();
}

export function sanitizeExternalUrl(raw: unknown): string | null {
  if (raw === '' || raw === null || raw === undefined) return '';
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.toString().length > 1000) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeLogoUrl(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Allow compact safe raster image data URLs uploaded by manager (blocks SVG XSS!)
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)) {
    if (trimmed.length > 350_000) {
      return null;
    }
    return trimmed;
  }

  // Otherwise only allow https:// or http:// image links
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.toString().length > 1000) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
