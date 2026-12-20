import { getActiveLang, getLocaleTag } from './i18n';

const MIN_STEAM64 = 76561197960265728n;
const MAX_STEAM64 = 76561202255233023n;

export function isValidSteamId64Client(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^\d{17}$/.test(trimmed)) return false;
  try {
    const val = BigInt(trimmed);
    return val >= MIN_STEAM64 && val <= MAX_STEAM64;
  } catch {
    return false;
  }
}

export function extractSteamId64Input(raw: string): string {
  const trimmed = raw.trim();
  // Support pasting https://steamcommunity.com/profiles/76561198... or bare SteamID64
  const match = trimmed.match(/7656\d{13}/);
  return match ? match[0] : trimmed;
}

export function getLeetifyProfileUrl(steamId64: string): string {
  return `https://leetify.com/app/profile/${encodeURIComponent(steamId64)}`;
}

export function getLeetifyMatchUrl(matchId: string): string {
  return `https://leetify.com/app/match-details/${encodeURIComponent(matchId)}`;
}

export function formatLeetifyRating(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}`;
}

export function getLeetifyRatingColorClass(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 'text-ink-subtle';
  if (val >= 1) return 'text-emerald-600 dark:text-[#4ADE80]';
  if (val > 0) return 'text-emerald-700 dark:text-[#86EFAC]';
  if (val <= -1) return 'text-red-600 dark:text-[#FCA5A5]';
  return 'text-ink';
}

export function formatPremierRating(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return '—';
  return val.toLocaleString(getLocaleTag(getActiveLang()));
}

export function getPremierColorClass(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return 'text-ink-subtle';
  if (val >= 30000) return 'text-amber-600 dark:text-[#FACC15]'; // Gold
  if (val >= 25000) return 'text-rose-600 dark:text-[#FB7185]'; // Red
  if (val >= 20000) return 'text-fuchsia-600 dark:text-[#E879F9]'; // Pink
  if (val >= 15000) return 'text-violet-600 dark:text-[#A78BFA]'; // Purple
  if (val >= 10000) return 'text-blue-600 dark:text-[#60A5FA]'; // Blue
  if (val >= 5000) return 'text-sky-600 dark:text-[#38BDF8]'; // Light blue
  return 'text-ink-muted';
}

export function formatDecimal(val: number | null | undefined, digits = 1): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return val.toFixed(digits);
}

export function formatPercent(val: number | null | undefined, digits = 1): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${val.toFixed(digits)}%`;
}

export function formatMapName(raw: string): string {
  if (!raw || raw === 'unknown') return '—';
  const cleaned = raw.replace(/^de_/, '').replace(/^cs_/, '');
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function formatDataSource(raw: string | null): string {
  if (!raw) return 'CS2';
  const key = raw.toLowerCase();
  if (key === 'matchmaking' || key === 'valve' || key === 'premier') return 'MM';
  if (key === 'faceit') return 'FACEIT';
  if (key === 'renown') return 'Renown';
  if (key === 'esportal') return 'Esportal';
  if (key === 'esea') return 'ESEA';
  if (key === 'matchmaking_competitive') return 'Comp';
  return raw.toUpperCase().slice(0, 8);
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(getLocaleTag(getActiveLang()), { day: '2-digit', month: '2-digit' });
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(getLocaleTag(getActiveLang()), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeAverage(values: Array<number | null | undefined>): number | null {
  const valid = values.filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v)
  );
  if (valid.length === 0) return null;
  return valid.reduce((sum, n) => sum + n, 0) / valid.length;
}
