/**
 * Adaptive team brand color engine:
 * Extracts vibrant yet tasteful dominant & secondary colors from an uploaded team logo
 * (via canvas sampling), enforces WCAG AA contrast for foreground ink on accent buttons,
 * and falls back cleanly to a refined neutral graphite/platinum palette.
 * Semantic colors (win / loss / warn / error) remain fixed across all teams.
 */

export interface TeamPalette {
  accent: string;
  secondary: string;
  hover: string;
  ink: string;
  soft: string;
  softStrong: string;
  border: string;
  glow: string;
  gradient: string;
  isDefault: boolean;
}

export const DEFAULT_NEUTRAL_PALETTE: TeamPalette = {
  accent: '#DCE4EE',
  secondary: '#8CA0B8',
  hover: '#EFF3F8',
  ink: '#0A0B0E',
  soft: 'rgba(220, 228, 238, 0.08)',
  softStrong: 'rgba(220, 228, 238, 0.16)',
  border: 'rgba(220, 228, 238, 0.24)',
  glow: 'rgba(140, 160, 184, 0.16)',
  gradient: 'rgba(140, 160, 184, 0.09)',
  isDefault: true,
};

export const DEFAULT_NEUTRAL_PALETTE_LIGHT: TeamPalette = {
  accent: '#181D27',
  secondary: '#475569',
  hover: '#273041',
  ink: '#FFFFFF',
  soft: 'rgba(24, 29, 39, 0.06)',
  softStrong: 'rgba(24, 29, 39, 0.12)',
  border: 'rgba(24, 29, 39, 0.20)',
  glow: 'rgba(51, 65, 85, 0.10)',
  gradient: 'rgba(71, 85, 105, 0.06)',
  isDefault: true,
};

export function getDefaultNeutralPalette(theme: 'light' | 'dark' = 'dark'): TeamPalette {
  return theme === 'light' ? DEFAULT_NEUTRAL_PALETTE_LIGHT : DEFAULT_NEUTRAL_PALETTE;
}

export const PRESET_BRAND_COLORS: { label: string; key: string; hex: string }[] = [
  { label: 'Лайм', key: 'color.lime', hex: '#A3E635' },
  { label: 'Янтарь', key: 'color.amber', hex: '#F59E0B' },
  { label: 'Коралл', key: 'color.coral', hex: '#F97316' },
  { label: 'Кобальт', key: 'color.cobalt', hex: '#3B82F6' },
  { label: 'Бирюза', key: 'color.teal', hex: '#14B8A6' },
  { label: 'Циан', key: 'color.cyan', hex: '#06B6D4' },
  { label: 'Кармин', key: 'color.crimson', hex: '#F43F5E' },
  { label: 'Платина', key: 'color.platinum', hex: '#DCE4EE' },
];

function clamp(val: number, min = 0, max = 255): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[a-f0-9]{6}$/i.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(f(hue + 1 / 3) * 255),
    Math.round(f(hue) * 255),
    Math.round(f(hue - 1 / 3) * 255),
  ];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(lumA: number, lumB: number): number {
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}

function normalizeAccentForUi(
  hex: string,
  theme: 'light' | 'dark'
): [number, number, number] | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  let [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);

  if (theme === 'light') {
    // Low-saturation near-white (like Platinum) maps to crisp deep graphite on light surfaces
    if (s <= 0.16 && l > 0.72) {
      return [24, 29, 39];
    }
    if (s > 0.08) {
      s = Math.min(0.88, Math.max(0.45, s));
    } else {
      s = 0.14;
    }
    // Keep high legibility against #FFFFFF / #F4F6F9 light surfaces
    l = Math.min(0.44, Math.max(0.28, l * 0.72));
    return hslToRgb(h, s, l);
  }

  // Dark graphite theme
  if (s > 0.08) {
    s = Math.min(0.86, Math.max(0.38, s));
  } else {
    s = 0.14;
  }
  l = Math.min(0.76, Math.max(0.52, l));
  return hslToRgb(h, s, l);
}

export function buildPaletteFromHex(
  primaryHex: string,
  secondaryHex?: string | null,
  gradientIntensity?: number | null,
  theme: 'light' | 'dark' = 'dark'
): TeamPalette {
  const primaryRgb = normalizeAccentForUi(primaryHex, theme);
  const intensity =
    typeof gradientIntensity === 'number' && Number.isFinite(gradientIntensity)
      ? Math.max(0, Math.min(100, gradientIntensity)) / 100
      : 0.55;

  if (!primaryRgb) {
    const base = getDefaultNeutralPalette(theme);
    return {
      ...base,
      glow:
        theme === 'light'
          ? `rgba(71, 85, 105, ${(0.14 * intensity).toFixed(3)})`
          : `rgba(140, 160, 184, ${(0.28 * intensity).toFixed(3)})`,
      gradient:
        theme === 'light'
          ? `rgba(71, 85, 105, ${(0.09 * intensity).toFixed(3)})`
          : `rgba(140, 160, 184, ${(0.18 * intensity).toFixed(3)})`,
    };
  }

  const [ph, ps, pl] = rgbToHsl(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  const accent = rgbToHex(primaryRgb[0], primaryRgb[1], primaryRgb[2]);

  let secondaryRgb: [number, number, number];
  const parsedSec = secondaryHex ? normalizeAccentForUi(secondaryHex, theme) : null;
  if (parsedSec) {
    secondaryRgb = parsedSec;
  } else {
    secondaryRgb = hslToRgb(
      ph + 26,
      Math.max(0.24, ps * 0.72),
      theme === 'light' ? Math.max(0.28, pl - 0.04) : Math.max(0.46, pl - 0.08)
    );
  }
  const secondary = rgbToHex(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);

  const hoverRgb = hslToRgb(
    ph,
    ps,
    theme === 'light' ? Math.max(0.22, pl - 0.06) : Math.min(0.84, pl + 0.08)
  );
  const hover = rgbToHex(hoverRgb[0], hoverRgb[1], hoverRgb[2]);

  const lum = relativeLuminance(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  const darkLum = relativeLuminance(10, 11, 14);
  const whiteLum = 1;
  const ink = contrastRatio(lum, darkLum) >= contrastRatio(lum, whiteLum) ? '#0A0B0E' : '#FFFFFF';

  const [r, g, b] = primaryRgb;
  const [sr, sg, sb] = secondaryRgb;

  const softAlpha = theme === 'light' ? 0.1 : 0.11;
  const softStrongAlpha = theme === 'light' ? 0.17 : 0.2;
  const borderAlpha = theme === 'light' ? 0.28 : 0.32;
  const glowScale = theme === 'light' ? 0.16 : 0.36;
  const gradScale = theme === 'light' ? 0.11 : 0.24;

  return {
    accent,
    secondary,
    hover,
    ink,
    soft: `rgba(${r}, ${g}, ${b}, ${softAlpha})`,
    softStrong: `rgba(${r}, ${g}, ${b}, ${softStrongAlpha})`,
    border: `rgba(${r}, ${g}, ${b}, ${borderAlpha})`,
    glow: `rgba(${r}, ${g}, ${b}, ${(glowScale * intensity).toFixed(3)})`,
    gradient: `rgba(${sr}, ${sg}, ${sb}, ${(gradScale * intensity).toFixed(3)})`,
    isDefault: false,
  };
}

/**
 * Extracts dominant primary & secondary brand colors from an image URL / data URL.
 * Skips transparent, near-black, and near-white pixels. Gracefully returns neutral fallback.
 */
export async function extractPaletteFromLogo(
  logoUrl: string | null | undefined
): Promise<{ primary: string; secondary: string | null } | null> {
  if (!logoUrl) return null;
  const isData = /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(logoUrl);
  const isHttp = /^https?:\/\//i.test(logoUrl);
  if (!isData && !isHttp) return null;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (isHttp) el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image load failed'));
      el.src = logoUrl;
    });

    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);

    const { data } = ctx.getImageData(0, 0, size, size);

    // Group pixels into 12 hue buckets (30° each) weighted by saturation & visual prominence
    const buckets = Array.from({ length: 12 }, () => ({
      weight: 0,
      r: 0,
      g: 0,
      b: 0,
    }));

    let validCount = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const [h, s, l] = rgbToHsl(r, g, b);

      // Ignore near-black, near-white, and desaturated grays
      if (l < 0.14 || l > 0.9 || s < 0.18) continue;

      const bucketIdx = Math.floor(((h % 360) + 360) % 360 / 30) % 12;
      const weight = s * (1 - Math.abs(l - 0.5) * 1.4);
      if (weight <= 0.05) continue;

      buckets[bucketIdx].weight += weight;
      buckets[bucketIdx].r += r * weight;
      buckets[bucketIdx].g += g * weight;
      buckets[bucketIdx].b += b * weight;
      validCount++;
    }

    if (validCount < 12) return null;

    const sorted = buckets
      .map((b, idx) => ({ ...b, idx }))
      .filter((b) => b.weight > 0.5)
      .sort((a, b) => b.weight - a.weight);

    if (sorted.length === 0) return null;

    const top = sorted[0];
    const primary = rgbToHex(top.r / top.weight, top.g / top.weight, top.b / top.weight);

    // Pick a distinct secondary bucket at least 2 buckets (60°) away if strong enough
    const second = sorted.find((cand) => {
      const diff = Math.abs(cand.idx - top.idx);
      const circular = Math.min(diff, 12 - diff);
      return circular >= 2 && cand.weight >= top.weight * 0.22;
    });

    const secondary = second
      ? rgbToHex(second.r / second.weight, second.g / second.weight, second.b / second.weight)
      : null;

    return { primary, secondary };
  } catch {
    return null;
  }
}

export function applyPaletteToDocument(palette: TeamPalette): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--brand-accent', palette.accent);
  root.style.setProperty('--brand-accent-secondary', palette.secondary);
  root.style.setProperty('--brand-accent-hover', palette.hover);
  root.style.setProperty('--brand-accent-ink', palette.ink);
  root.style.setProperty('--brand-accent-soft', palette.soft);
  root.style.setProperty('--brand-accent-soft-strong', palette.softStrong);
  root.style.setProperty('--brand-border', palette.border);
  root.style.setProperty('--brand-glow', palette.glow);
  root.style.setProperty('--brand-gradient', palette.gradient);
}

/**
 * Deterministic subtle avatar tint for players without photo URLs.
 */
export function getInitialsAvatarStyle(
  seed: string,
  theme?: 'light' | 'dark'
): {
  bg: string;
  fg: string;
  border: string;
} {
  const resolved =
    theme ??
    (typeof document !== 'undefined' && !document.documentElement.classList.contains('dark')
      ? 'light'
      : 'dark');

  const darkPalette = [
    { bg: 'rgba(100,116,139,0.22)', fg: '#E2E8F0', border: 'rgba(148,163,184,0.28)' },
    { bg: 'rgba(59,130,246,0.18)', fg: '#BFDBFE', border: 'rgba(59,130,246,0.30)' },
    { bg: 'rgba(20,184,166,0.18)', fg: '#99F6E4', border: 'rgba(20,184,166,0.30)' },
    { bg: 'rgba(245,158,11,0.16)', fg: '#FDE68A', border: 'rgba(245,158,11,0.28)' },
    { bg: 'rgba(163,230,53,0.15)', fg: '#D9F99D', border: 'rgba(163,230,53,0.26)' },
    { bg: 'rgba(244,63,94,0.16)', fg: '#FECDD3', border: 'rgba(244,63,94,0.28)' },
  ];

  const lightPalette = [
    { bg: 'rgba(71,85,105,0.12)', fg: '#1E293B', border: 'rgba(71,85,105,0.24)' },
    { bg: 'rgba(37,99,235,0.11)', fg: '#1D4ED8', border: 'rgba(37,99,235,0.24)' },
    { bg: 'rgba(13,148,136,0.11)', fg: '#0F766E', border: 'rgba(13,148,136,0.24)' },
    { bg: 'rgba(217,119,6,0.12)', fg: '#B45309', border: 'rgba(217,119,6,0.24)' },
    { bg: 'rgba(101,163,13,0.12)', fg: '#3F6212', border: 'rgba(101,163,13,0.24)' },
    { bg: 'rgba(225,29,72,0.11)', fg: '#BE123C', border: 'rgba(225,29,72,0.24)' },
  ];

  const palette = resolved === 'light' ? lightPalette : darkPalette;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}
