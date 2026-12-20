import { getActiveLang, getLocaleTag, SupportedLang, translate } from './i18n';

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

export function formatLocalizedDate(dateISO: string, lang: SupportedLang = getActiveLang()): string {
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  const [year, month, day] = dateISO.split('-').map(Number);
  if (!year || !month || !day) return dateISO;

  const target = new Date(year, month - 1, day, 12, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  if (diffDays === 0) return translate(lang, 'common.today');
  if (diffDays === 1) return translate(lang, 'common.tomorrow');
  if (diffDays === -1) return translate(lang, 'common.yesterday');

  const formatter = new Intl.DateTimeFormat(getLocaleTag(lang), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const text = formatter.format(target);
  return text.charAt(0).toUpperCase() + text.slice(1).replace(/\.$/, '');
}

export function formatRussianDate(dateISO: string, lang?: SupportedLang): string {
  return formatLocalizedDate(dateISO, lang ?? getActiveLang());
}
