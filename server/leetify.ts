import type {
  LeetifyMatchItem,
  LeetifyMatchOutcome,
  LeetifyPlayerDetail,
  LeetifyPlayerSummary,
} from '../src/types.ts';

const LEETIFY_API_BASE = 'https://api-public.cs-prod.leetify.com';
const UPSTREAM_TIMEOUT_MS = 8000;

// Cache TTLs (in milliseconds)
const OK_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min
const NEGATIVE_CACHE_TTL_MS = 5 * 60 * 1000; // 5 min for 404 / private
const ERROR_CACHE_TTL_MS = 60 * 1000; // 1 min for transient upstream failures
const MANUAL_REFRESH_COOLDOWN_MS = 60 * 1000; // 60 s per SteamID64

// Sliding-window rate limits
const GLOBAL_WINDOW_MS = 60 * 1000;
const GLOBAL_MAX_REQUESTS = 50; // safely below Leetify's 60 req/min bucket
const USER_WINDOW_MS = 60 * 1000;
const USER_MAX_REQUESTS = 14;

const MIN_STEAM64 = 76561197960265728n;
const MAX_STEAM64 = 76561202255233023n;

interface CachedEntry {
  detail: Omit<LeetifyPlayerDetail, 'memberId' | 'cached' | 'stale' | 'cooldownRemainingSec'>;
  cachedAt: number;
  expiresAt: number;
  lastForcedAt: number;
}

const profileCache = new Map<string, CachedEntry>();
const inFlightRequests = new Map<
  string,
  Promise<Omit<LeetifyPlayerDetail, 'memberId' | 'cached' | 'stale' | 'cooldownRemainingSec'>>
>();

const globalRequestTimestamps: number[] = [];
const userRequestTimestamps = new Map<string, number[]>();

export function isLeetifyConfigured(): boolean {
  return Boolean(process.env.LEETIFY_API_KEY?.trim());
}

function getApiKey(): string | null {
  const key = process.env.LEETIFY_API_KEY?.trim();
  return key ? key : null;
}

export function normalizeSteamId64(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  if (typeof raw !== 'string' && typeof raw !== 'number') return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (!/^\d{17}$/.test(trimmed)) return undefined;
  try {
    const val = BigInt(trimmed);
    if (val < MIN_STEAM64 || val > MAX_STEAM64) return undefined;
  } catch {
    return undefined;
  }
  return trimmed;
}

export function isValidSteamId64(value: string | null | undefined): value is string {
  return typeof value === 'string' && normalizeSteamId64(value) === value;
}

function pruneWindow(arr: number[], windowMs: number, now: number): number[] {
  const cutoff = now - windowMs;
  let i = 0;
  while (i < arr.length && arr[i] <= cutoff) i++;
  if (i > 0) arr.splice(0, i);
  return arr;
}

export function checkUserRateLimit(userKey: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const list = pruneWindow(userRequestTimestamps.get(userKey) ?? [], USER_WINDOW_MS, now);
  if (list.length >= USER_MAX_REQUESTS) {
    const oldest = list[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + USER_WINDOW_MS - now) / 1000)),
    };
  }
  list.push(now);
  userRequestTimestamps.set(userKey, list);
  // Prevent unbounded growth of user bucket map
  if (userRequestTimestamps.size > 500) {
    for (const [k, v] of userRequestTimestamps.entries()) {
      pruneWindow(v, USER_WINDOW_MS, now);
      if (v.length === 0) userRequestTimestamps.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

function consumeGlobalSlot(): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  pruneWindow(globalRequestTimestamps, GLOBAL_WINDOW_MS, now);
  if (globalRequestTimestamps.length >= GLOBAL_MAX_REQUESTS) {
    const oldest = globalRequestTimestamps[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + GLOBAL_WINDOW_MS - now) / 1000)),
    };
  }
  globalRequestTimestamps.push(now);
  return { allowed: true, retryAfterSec: 0 };
}

function asFiniteNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function scaleFractionToPct(val: unknown): number | null {
  const n = asFiniteNumber(val);
  if (n === null) return null;
  // Leetify returns some percentages as 0..1 fractions and others already as 0..100
  return Math.abs(n) <= 1 ? n * 100 : n;
}

function parseRetryAfter(headerVal: string | null): number | null {
  if (!headerVal) return null;
  const parsed = Number.parseInt(headerVal.trim(), 10);
  if (Number.isFinite(parsed) && parsed > 0 && parsed <= 3600) {
    return parsed;
  }
  return null;
}

function emptyDetailBase(
  steamId64: string | null,
  status: LeetifyPlayerDetail['status'],
  error: string | null,
  retryAfterSec: number | null = null
): Omit<LeetifyPlayerDetail, 'memberId' | 'cached' | 'stale' | 'cooldownRemainingSec'> {
  return {
    steamId64,
    status,
    error,
    privacyMode: null,
    leetifyName: null,
    leetifyId: null,
    premier: null,
    leetifyRating: null,
    aim: null,
    positioning: null,
    utility: null,
    ctLeetify: null,
    tLeetify: null,
    kd: null,
    adr: null,
    winrate: null,
    hsPct: null,
    reactionTimeMs: null,
    preaim: null,
    accuracyEnemySpotted: null,
    sprayAccuracy: null,
    totalMatches: null,
    recentMatchesCount: 0,
    recentWins: 0,
    recentLosses: 0,
    recentDraws: 0,
    hasDetailedMatchStats: false,
    fetchedAt: new Date().toISOString(),
    retryAfterSec,
    matches: [],
  };
}

interface RawLeetifyProfile {
  privacy_mode?: string;
  winrate?: number | null;
  total_matches?: number | null;
  name?: string | null;
  id?: string | null;
  steam64_id?: string | null;
  ranks?: {
    leetify?: number | null;
    premier?: number | null;
  } | null;
  rating?: {
    aim?: number | null;
    positioning?: number | null;
    utility?: number | null;
    ct_leetify?: number | null;
    t_leetify?: number | null;
  } | null;
  stats?: {
    reaction_time_ms?: number | null;
    preaim?: number | null;
    accuracy_enemy_spotted?: number | null;
    spray_accuracy?: number | null;
  } | null;
  recent_matches?: Array<{
    id?: string;
    finished_at?: string | null;
    data_source?: string | null;
    outcome?: string | null;
    map_name?: string | null;
    leetify_rating?: number | null;
    score?: [number, number] | number[];
    preaim?: number | null;
    reaction_time_ms?: number | null;
    accuracy_enemy_spotted?: number | null;
    spray_accuracy?: number | null;
  }>;
}

interface RawMatchPlayerStats {
  steam64_id?: string;
  initial_team_number?: number;
  total_kills?: number | null;
  total_deaths?: number | null;
  total_assists?: number | null;
  total_damage?: number | null;
  total_hs_kills?: number | null;
  kd_ratio?: number | null;
  dpr?: number | null;
  rounds_count?: number | null;
  rounds_won?: number | null;
  rounds_lost?: number | null;
  leetify_rating?: number | null;
  ct_leetify_rating?: number | null;
  t_leetify_rating?: number | null;
  reaction_time?: number | null;
  preaim?: number | null;
  accuracy_enemy_spotted?: number | null;
  spray_accuracy?: number | null;
}

interface RawLeetifyMatchDetails {
  id?: string;
  finished_at?: string | null;
  data_source?: string | null;
  map_name?: string | null;
  team_scores?: Array<{ team_number?: number; score?: number }>;
  stats?: RawMatchPlayerStats[];
}

function normalizeDetailedMatches(
  rawMatches: RawLeetifyMatchDetails[],
  steamId64: string
): LeetifyMatchItem[] {
  const result: LeetifyMatchItem[] = [];

  for (const m of rawMatches) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !m.id) continue;
    const statsList = Array.isArray(m.stats) ? m.stats : [];
    const me = statsList.find((s) => s && String(s.steam64_id ?? '') === steamId64);
    if (!me) continue;

    let ourScore: number | null = null;
    let opponentScore: number | null = null;
    let outcome: LeetifyMatchOutcome = 'unknown';

    const scores = Array.isArray(m.team_scores) ? m.team_scores : [];
    const myTeamNum = asFiniteNumber(me.initial_team_number);
    if (scores.length === 2 && myTeamNum !== null) {
      const own = scores.find((s) => s?.team_number === myTeamNum);
      const opp = scores.find((s) => s?.team_number !== myTeamNum);
      const sOwn = asFiniteNumber(own?.score);
      const sOpp = asFiniteNumber(opp?.score);
      if (sOwn !== null && sOpp !== null) {
        ourScore = sOwn;
        opponentScore = sOpp;
        outcome = sOwn > sOpp ? 'win' : sOwn < sOpp ? 'loss' : 'draw';
      }
    } else {
      const rw = asFiniteNumber(me.rounds_won);
      const rl = asFiniteNumber(me.rounds_lost);
      if (rw !== null && rl !== null) {
        ourScore = rw;
        opponentScore = rl;
        outcome = rw > rl ? 'win' : rw < rl ? 'loss' : 'draw';
      }
    }

    const kills = asFiniteNumber(me.total_kills);
    const deaths = asFiniteNumber(me.total_deaths);
    const assists = asFiniteNumber(me.total_assists);
    const damage = asFiniteNumber(me.total_damage);
    const rounds = asFiniteNumber(me.rounds_count);
    const hsKills = asFiniteNumber(me.total_hs_kills);

    const kdFromTotals =
      kills !== null && deaths !== null
        ? deaths > 0
          ? kills / deaths
          : kills
        : asFiniteNumber(me.kd_ratio);

    const adrFromTotals =
      damage !== null && rounds !== null && rounds > 0
        ? damage / rounds
        : asFiniteNumber(me.dpr);

    const hsPct =
      hsKills !== null && kills !== null && kills > 0
        ? (hsKills / kills) * 100
        : null;

    const rawLeetifyRating = asFiniteNumber(me.leetify_rating);
    const rawCtRating = asFiniteNumber(me.ct_leetify_rating);
    const rawTRating = asFiniteNumber(me.t_leetify_rating);
    const rawReaction = asFiniteNumber(me.reaction_time);

    result.push({
      id: m.id,
      finishedAt: typeof m.finished_at === 'string' ? m.finished_at : null,
      mapName: typeof m.map_name === 'string' && m.map_name ? m.map_name : 'unknown',
      dataSource: typeof m.data_source === 'string' ? m.data_source : null,
      outcome,
      ourScore,
      opponentScore,
      leetifyRating: rawLeetifyRating !== null ? roundTo(rawLeetifyRating * 100, 2) : null,
      ctLeetifyRating: rawCtRating !== null ? roundTo(rawCtRating * 100, 2) : null,
      tLeetifyRating: rawTRating !== null ? roundTo(rawTRating * 100, 2) : null,
      kills,
      deaths,
      assists,
      kd: kdFromTotals !== null ? roundTo(kdFromTotals, 2) : null,
      damage,
      rounds,
      adr: adrFromTotals !== null ? roundTo(adrFromTotals, 1) : null,
      hsKills,
      hsPct: hsPct !== null ? roundTo(hsPct, 1) : null,
      reactionTimeMs: rawReaction !== null ? Math.round(rawReaction * 1000) : null,
      preaim: asFiniteNumber(me.preaim) !== null ? roundTo(me.preaim as number, 1) : null,
      accuracyEnemySpotted:
        scaleFractionToPct(me.accuracy_enemy_spotted) !== null
          ? roundTo(scaleFractionToPct(me.accuracy_enemy_spotted) as number, 1)
          : null,
      sprayAccuracy:
        scaleFractionToPct(me.spray_accuracy) !== null
          ? roundTo(scaleFractionToPct(me.spray_accuracy) as number, 1)
          : null,
    });
  }

  result.sort((a, b) => {
    const ta = a.finishedAt ? Date.parse(a.finishedAt) : 0;
    const tb = b.finishedAt ? Date.parse(b.finishedAt) : 0;
    return tb - ta;
  });

  return result;
}

function normalizeProfileRecentMatches(
  profile: RawLeetifyProfile
): LeetifyMatchItem[] {
  const list = Array.isArray(profile.recent_matches) ? profile.recent_matches : [];
  const items: LeetifyMatchItem[] = [];

  for (const m of list) {
    if (!m || typeof m.id !== 'string' || !m.id) continue;
    const rawOutcome = String(m.outcome ?? '').toLowerCase();
    const outcome: LeetifyMatchOutcome =
      rawOutcome === 'win'
        ? 'win'
        : rawOutcome === 'loss'
          ? 'loss'
          : rawOutcome === 'tie' || rawOutcome === 'draw'
            ? 'draw'
            : 'unknown';

    const scoreArr = Array.isArray(m.score) ? m.score : [];
    const ourScore = asFiniteNumber(scoreArr[0]);
    const opponentScore = asFiniteNumber(scoreArr[1]);
    const lr = asFiniteNumber(m.leetify_rating);
    // In Leetify /v3/profile recent_matches example, leetify_rating is a decimal (-0.0014 -> -0.14)
    const scaledLr =
      lr !== null ? roundTo(Math.abs(lr) <= 1.5 ? lr * 100 : lr, 2) : null;

    items.push({
      id: m.id,
      finishedAt: typeof m.finished_at === 'string' ? m.finished_at : null,
      mapName: typeof m.map_name === 'string' && m.map_name ? m.map_name : 'unknown',
      dataSource: typeof m.data_source === 'string' ? m.data_source : null,
      outcome,
      ourScore,
      opponentScore,
      leetifyRating: scaledLr,
      ctLeetifyRating: null,
      tLeetifyRating: null,
      kills: null,
      deaths: null,
      assists: null,
      kd: null,
      damage: null,
      rounds: null,
      adr: null,
      hsKills: null,
      hsPct: null,
      reactionTimeMs:
        asFiniteNumber(m.reaction_time_ms) !== null
          ? Math.round(m.reaction_time_ms as number)
          : null,
      preaim: asFiniteNumber(m.preaim) !== null ? roundTo(m.preaim as number, 1) : null,
      accuracyEnemySpotted:
        asFiniteNumber(m.accuracy_enemy_spotted) !== null
          ? roundTo(m.accuracy_enemy_spotted as number, 1)
          : null,
      sprayAccuracy:
        asFiniteNumber(m.spray_accuracy) !== null
          ? roundTo(m.spray_accuracy as number, 1)
          : null,
    });
  }

  items.sort((a, b) => {
    const ta = a.finishedAt ? Date.parse(a.finishedAt) : 0;
    const tb = b.finishedAt ? Date.parse(b.finishedAt) : 0;
    return tb - ta;
  });

  return items;
}

async function leetifyFetchJson(
  pathWithQuery: string,
  apiKey: string
): Promise<{ status: number; data: unknown; retryAfterSec: number | null }> {
  const slot = consumeGlobalSlot();
  if (!slot.allowed) {
    return { status: 429, data: null, retryAfterSec: slot.retryAfterSec };
  }

  const url = `${LEETIFY_API_BASE}${pathWithQuery}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  const retryAfterSec = parseRetryAfter(response.headers.get('retry-after'));
  if (!response.ok) {
    return { status: response.status, data: null, retryAfterSec };
  }

  const data = await response.json().catch(() => null);
  return { status: response.status, data, retryAfterSec };
}

async function fetchFromUpstream(
  steamId64: string,
  apiKey: string
): Promise<{
  detail: Omit<LeetifyPlayerDetail, 'memberId' | 'cached' | 'stale' | 'cooldownRemainingSec'>;
  ttlMs: number;
}> {
  const encodedId = encodeURIComponent(steamId64);
  const profileRes = await leetifyFetchJson(`/v3/profile?steam64_id=${encodedId}`, apiKey);

  if (profileRes.status === 404) {
    return {
      detail: emptyDetailBase(
        steamId64,
        'not_found',
        'Профиль с этим SteamID64 не найден в Leetify (возможно, игрок не зарегистрирован на платформе).'
      ),
      ttlMs: NEGATIVE_CACHE_TTL_MS,
    };
  }

  if (profileRes.status === 401 || profileRes.status === 403) {
    return {
      detail: emptyDetailBase(
        steamId64,
        'error',
        profileRes.status === 401
          ? 'Неверный или отклонённый ключ LEETIFY_API_KEY на сервере.'
          : 'Доступ к профилю Leetify ограничен.'
      ),
      ttlMs: ERROR_CACHE_TTL_MS,
    };
  }

  if (profileRes.status === 429) {
    return {
      detail: emptyDetailBase(
        steamId64,
        'rate_limited',
        'Превышен лимит запросов к Leetify API. Повторите попытку позже.',
        profileRes.retryAfterSec ?? 60
      ),
      ttlMs: (profileRes.retryAfterSec ?? 60) * 1000,
    };
  }

  if (profileRes.status < 200 || profileRes.status >= 300 || !profileRes.data || typeof profileRes.data !== 'object') {
    return {
      detail: emptyDetailBase(
        steamId64,
        'error',
        `Leetify API временно недоступен (HTTP ${profileRes.status}).`
      ),
      ttlMs: ERROR_CACHE_TTL_MS,
    };
  }

  const profile = profileRes.data as RawLeetifyProfile;
  const privacyMode = typeof profile.privacy_mode === 'string' ? profile.privacy_mode.toLowerCase() : null;

  // Strictly respect Leetify privacy settings: never display private profile metrics
  if (privacyMode && privacyMode !== 'public') {
    const base = emptyDetailBase(
      steamId64,
      'private',
      'Статистика игрока скрыта настройками приватности в Leetify.'
    );
    base.privacyMode = privacyMode;
    base.leetifyName = typeof profile.name === 'string' ? profile.name : null;
    return { detail: base, ttlMs: NEGATIVE_CACHE_TTL_MS };
  }

  // Fetch /v3/profile/matches for accurate K/D, ADR, HS% and match-by-match stats
  let matches: LeetifyMatchItem[] = [];
  let hasDetailedMatchStats = false;
  let rateLimitedOnMatches = false;
  let matchesRetryAfter: number | null = null;

  try {
    const matchesRes = await leetifyFetchJson(`/v3/profile/matches?steam64_id=${encodedId}`, apiKey);
    if (matchesRes.status === 429) {
      rateLimitedOnMatches = true;
      matchesRetryAfter = matchesRes.retryAfterSec ?? 60;
    } else if (matchesRes.status >= 200 && matchesRes.status < 300 && Array.isArray(matchesRes.data)) {
      matches = normalizeDetailedMatches(matchesRes.data as RawLeetifyMatchDetails[], steamId64);
      hasDetailedMatchStats = matches.some((m) => m.kills !== null || m.adr !== null);
    }
  } catch {
    // Profile data is still valid; fall back to recent_matches embedded in /v3/profile
  }

  if (matches.length === 0) {
    matches = normalizeProfileRecentMatches(profile);
  }

  // Aggregate accurate real metrics from detailed match history (no fabricated fallbacks)
  let totalKills = 0;
  let totalDeaths = 0;
  let kdMatches = 0;
  let totalDamage = 0;
  let totalRounds = 0;
  let adrMatches = 0;
  let totalHsKills = 0;
  let hsKillsBase = 0;
  let recentWins = 0;
  let recentLosses = 0;
  let recentDraws = 0;

  for (const m of matches) {
    if (m.outcome === 'win') recentWins++;
    else if (m.outcome === 'loss') recentLosses++;
    else if (m.outcome === 'draw') recentDraws++;

    if (m.kills !== null && m.deaths !== null) {
      totalKills += m.kills;
      totalDeaths += m.deaths;
      kdMatches++;
    }
    if (m.damage !== null && m.rounds !== null && m.rounds > 0) {
      totalDamage += m.damage;
      totalRounds += m.rounds;
      adrMatches++;
    }
    if (m.hsKills !== null && m.kills !== null && m.kills > 0) {
      totalHsKills += m.hsKills;
      hsKillsBase += m.kills;
    }
  }

  const kd =
    kdMatches > 0
      ? roundTo(totalDeaths > 0 ? totalKills / totalDeaths : totalKills, 2)
      : null;

  const adr =
    adrMatches > 0 && totalRounds > 0
      ? roundTo(totalDamage / totalRounds, 1)
      : null;

  const hsPct = hsKillsBase > 0 ? roundTo((totalHsKills / hsKillsBase) * 100, 1) : null;

  const rawWinrate = asFiniteNumber(profile.winrate);
  const winrate =
    rawWinrate !== null
      ? roundTo(Math.abs(rawWinrate) <= 1 ? rawWinrate * 100 : rawWinrate, 1)
      : null;

  const premier = asFiniteNumber(profile.ranks?.premier);
  const leetifyRating = asFiniteNumber(profile.ranks?.leetify);
  const aim = asFiniteNumber(profile.rating?.aim);
  const positioning = asFiniteNumber(profile.rating?.positioning);
  const utility = asFiniteNumber(profile.rating?.utility);
  const rawCt = asFiniteNumber(profile.rating?.ct_leetify);
  const rawT = asFiniteNumber(profile.rating?.t_leetify);

  const detail: Omit<LeetifyPlayerDetail, 'memberId' | 'cached' | 'stale' | 'cooldownRemainingSec'> = {
    steamId64,
    status: 'ok',
    error: rateLimitedOnMatches
      ? 'Профиль загружен, но история матчей временно ограничена лимитом Leetify API.'
      : null,
    privacyMode,
    leetifyName: typeof profile.name === 'string' ? profile.name : null,
    leetifyId: typeof profile.id === 'string' ? profile.id : null,
    premier: premier !== null ? Math.round(premier) : null,
    leetifyRating: leetifyRating !== null ? roundTo(leetifyRating, 2) : null,
    aim: aim !== null ? roundTo(aim, 1) : null,
    positioning: positioning !== null ? roundTo(positioning, 1) : null,
    utility: utility !== null ? roundTo(utility, 1) : null,
    ctLeetify: rawCt !== null ? roundTo(rawCt * 100, 2) : null,
    tLeetify: rawT !== null ? roundTo(rawT * 100, 2) : null,
    kd,
    adr,
    winrate,
    hsPct,
    reactionTimeMs:
      asFiniteNumber(profile.stats?.reaction_time_ms) !== null
        ? Math.round(profile.stats!.reaction_time_ms as number)
        : null,
    preaim:
      asFiniteNumber(profile.stats?.preaim) !== null
        ? roundTo(profile.stats!.preaim as number, 1)
        : null,
    accuracyEnemySpotted:
      asFiniteNumber(profile.stats?.accuracy_enemy_spotted) !== null
        ? roundTo(profile.stats!.accuracy_enemy_spotted as number, 1)
        : null,
    sprayAccuracy:
      asFiniteNumber(profile.stats?.spray_accuracy) !== null
        ? roundTo(profile.stats!.spray_accuracy as number, 1)
        : null,
    totalMatches:
      asFiniteNumber(profile.total_matches) !== null
        ? Math.round(profile.total_matches as number)
        : null,
    recentMatchesCount: matches.length,
    recentWins,
    recentLosses,
    recentDraws,
    hasDetailedMatchStats,
    fetchedAt: new Date().toISOString(),
    retryAfterSec: matchesRetryAfter,
    matches: matches.slice(0, 30),
  };

  return {
    detail,
    ttlMs: rateLimitedOnMatches ? ERROR_CACHE_TTL_MS : OK_CACHE_TTL_MS,
  };
}

export async function getPlayerLeetifyDetail(
  memberId: string,
  steamId64: string | null | undefined,
  options: { forceRefresh?: boolean } = {}
): Promise<LeetifyPlayerDetail> {
  if (!isValidSteamId64(steamId64)) {
    return {
      ...emptyDetailBase(null, 'unlinked', 'SteamID64 не привязан к этому игроку.'),
      memberId,
      cached: false,
      stale: false,
      cooldownRemainingSec: 0,
    };
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      ...emptyDetailBase(
        steamId64,
        'unconfigured',
        'Переменная окружения LEETIFY_API_KEY не настроена на сервере.'
      ),
      memberId,
      cached: false,
      stale: false,
      cooldownRemainingSec: 0,
    };
  }

  const now = Date.now();
  const cached = profileCache.get(steamId64);
  const forceRefresh = Boolean(options.forceRefresh);

  if (cached) {
    const cooldownLeft = Math.max(
      0,
      Math.ceil((cached.lastForcedAt + MANUAL_REFRESH_COOLDOWN_MS - now) / 1000)
    );

    if (!forceRefresh && now < cached.expiresAt) {
      return {
        ...cached.detail,
        memberId,
        cached: true,
        stale: false,
        cooldownRemainingSec: cooldownLeft,
      };
    }

    if (forceRefresh && cooldownLeft > 0) {
      return {
        ...cached.detail,
        memberId,
        cached: true,
        stale: now >= cached.expiresAt,
        cooldownRemainingSec: cooldownLeft,
      };
    }
  }

  let promise = inFlightRequests.get(steamId64);
  if (!promise) {
    promise = (async () => {
      try {
        const { detail, ttlMs } = await fetchFromUpstream(steamId64, apiKey);

        // If rate-limited or transient error and we have a good cached entry, serve stale cache
        if (
          (detail.status === 'rate_limited' || detail.status === 'error') &&
          cached &&
          cached.detail.status === 'ok'
        ) {
          profileCache.set(steamId64, {
            detail: cached.detail,
            cachedAt: cached.cachedAt,
            expiresAt: Date.now() + ERROR_CACHE_TTL_MS,
            lastForcedAt: Date.now(),
          });
          return detail;
        }

        profileCache.set(steamId64, {
          detail,
          cachedAt: Date.now(),
          expiresAt: Date.now() + ttlMs,
          lastForcedAt: Date.now(),
        });
        return detail;
      } catch (err) {
        const isTimeout =
          err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
        const failDetail = emptyDetailBase(
          steamId64,
          'error',
          isTimeout
            ? 'Превышено время ожидания ответа от Leetify API.'
            : 'Не удалось связаться с Leetify API.'
        );
        profileCache.set(steamId64, {
          detail: cached?.detail.status === 'ok' ? cached.detail : failDetail,
          cachedAt: cached?.detail.status === 'ok' ? cached.cachedAt : Date.now(),
          expiresAt: Date.now() + ERROR_CACHE_TTL_MS,
          lastForcedAt: Date.now(),
        });
        return failDetail;
      } finally {
        inFlightRequests.delete(steamId64);
      }
    })();
    inFlightRequests.set(steamId64, promise);
  }

  const fresh = await promise;
  const shouldServeStale =
    (fresh.status === 'rate_limited' || fresh.status === 'error') &&
    cached &&
    cached.detail.status === 'ok';

  if (shouldServeStale && cached) {
    return {
      ...cached.detail,
      memberId,
      error: fresh.error,
      retryAfterSec: fresh.retryAfterSec,
      cached: true,
      stale: true,
      cooldownRemainingSec: Math.ceil(MANUAL_REFRESH_COOLDOWN_MS / 1000),
    };
  }

  return {
    ...fresh,
    memberId,
    cached: false,
    stale: false,
    cooldownRemainingSec: Math.ceil(MANUAL_REFRESH_COOLDOWN_MS / 1000),
  };
}

export function stripDetailToSummary(detail: LeetifyPlayerDetail): LeetifyPlayerSummary {
  const { matches: _matches, ...summary } = detail;
  return summary;
}

export async function getTeamLeetifySummaries(
  members: Array<{ id: string; steamId64?: string | null }>,
  options: { forceRefresh?: boolean } = {}
): Promise<LeetifyPlayerSummary[]> {
  const results: LeetifyPlayerSummary[] = new Array(members.length);
  const CONCURRENCY = 2; // gentle on Leetify's 60 req/min limit (each player <= 2 calls)

  for (let i = 0; i < members.length; i += CONCURRENCY) {
    const batch = members.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(
      batch.map((m) =>
        getPlayerLeetifyDetail(m.id, m.steamId64, options).then(stripDetailToSummary)
      )
    );
    for (let j = 0; j < settled.length; j++) {
      results[i + j] = settled[j];
    }
  }

  return results;
}
