import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { getInitialsAvatarStyle } from '../lib/colorTheme';
import { usePreferences } from '../contexts/PreferencesContext';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3 text-xs rounded-lg gap-1.5',
  md: 'min-h-[44px] sm:min-h-[42px] px-4 text-xs sm:text-sm rounded-lg gap-2',
  lg: 'min-h-[48px] px-5 text-sm rounded-xl gap-2',
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'brand-bg font-semibold border border-transparent',
  secondary:
    'bg-surface-elevated hover:bg-surface-raised text-ink font-medium border border-line hover:border-line-strong',
  ghost:
    'bg-transparent hover:bg-hover text-ink-muted hover:text-ink font-medium border border-transparent',
  danger:
    'bg-red-500/10 hover:bg-red-500/18 text-red-600 dark:text-[#FCA5A5] font-medium border border-red-500/25',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-canvas ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}

interface SurfaceCardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  delayMs?: number;
}

export function SurfaceCard({
  children,
  className = '',
  interactive = false,
  delayMs = 0,
}: SurfaceCardProps) {
  return (
    <div
      style={delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
      className={`surface-card stagger-item ${interactive ? 'surface-card-interactive' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

interface AnimatedNumberProps {
  value: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}

export function AnimatedNumber({
  value,
  suffix = '',
  prefix = '',
  durationMs = 460,
  className = '',
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    prevRef.current = value;

    if (start === end) {
      setDisplay(end);
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplay(end);
      return;
    }

    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + (end - start) * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);

  return (
    <span className={`font-mono-tabular ${className}`}>
      {prefix}
      {display}
      {suffix}
    </span>
  );
}

interface PlayerAvatarProps {
  nick: string;
  sizeClass?: string;
  textClass?: string;
}

export function PlayerAvatar({
  nick,
  sizeClass = 'w-9 h-9',
  textClass = 'text-xs',
}: PlayerAvatarProps) {
  const { resolvedTheme } = usePreferences();
  const tone = getInitialsAvatarStyle(nick || 'P', resolvedTheme);
  const initials = (nick || 'P').trim().slice(0, 2).toUpperCase();
  return (
    <div
      aria-hidden="true"
      style={{
        backgroundColor: tone.bg,
        color: tone.fg,
        borderColor: tone.border,
      }}
      className={`${sizeClass} rounded-lg border flex items-center justify-center font-display font-semibold tracking-tight shrink-0 select-none ${textClass}`}
    >
      {initials}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="w-full page-px-safe main-safe-pad space-y-5">
      {/* Banner skeleton */}
      <div className="h-32 sm:h-36 rounded-2xl skeleton-shimmer border border-line" />
      {/* Asymmetric grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 h-72 rounded-2xl skeleton-shimmer border border-line" />
        <div className="lg:col-span-4 h-72 rounded-2xl skeleton-shimmer border border-line" />
        <div className="lg:col-span-7 h-64 rounded-2xl skeleton-shimmer border border-line" />
        <div className="lg:col-span-5 h-64 rounded-2xl skeleton-shimmer border border-line" />
      </div>
    </div>
  );
}

export const MAP_MEDIA: Record<
  string,
  { image?: string; fallbackClass: string; scrimClass: string }
> = {
  mirage: {
    image: '/src/assets/images/map_mirage_bg_1797698330756.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#3A2B1D] via-[#1C1814] to-[#0E1014]',
    scrimClass: 'from-[#0A0B0E]/92 via-[#0A0B0E]/72 to-[#0A0B0E]/30',
  },
  dust2: {
    image: '/src/assets/images/map_dust2_bg_1797698330803.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#4D361F] via-[#211A14] to-[#0E1014]',
    scrimClass: 'from-[#0A0B0E]/92 via-[#0A0B0E]/70 to-[#0A0B0E]/28',
  },
  ancient: {
    image: '/src/assets/images/map_ancient_bg_1797698330984.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#173026] via-[#121B18] to-[#0E1014]',
    scrimClass: 'from-[#0A0B0E]/92 via-[#0A0B0E]/70 to-[#0A0B0E]/28',
  },
  cache: {
    image: '/src/assets/images/map_cache_bg_1797698330660.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#233036] via-[#161B1F] to-[#0E1014]',
    scrimClass: 'from-[#0A0B0E]/92 via-[#0A0B0E]/72 to-[#0A0B0E]/30',
  },
  inferno: {
    image: '/src/assets/images/map_inferno_bg_1797698332258.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#4A281E] via-[#201613] to-[#0E1014]',
    scrimClass: 'from-[#0A0B0E]/92 via-[#0A0B0E]/72 to-[#0A0B0E]/30',
  },
  anubis: {
    fallbackClass:
      'bg-[radial-gradient(ellipse_at_80%_25%,rgba(196,154,88,0.36),transparent_58%),radial-gradient(ellipse_at_88%_88%,rgba(34,116,120,0.28),transparent_60%),linear-gradient(135deg,#282118_0%,#16181A_55%,#0F1718_100%)]',
    scrimClass: 'from-[#0A0B0E]/90 via-[#0A0B0E]/60 to-transparent',
  },
  nuke: {
    image: '/src/assets/images/map_nuke_bg_1797698332358.jpg',
    fallbackClass: 'bg-gradient-to-br from-[#1C2D3D] via-[#141A21] to-[#0E1014]',
    scrimClass: 'from-[#0A0B0E]/92 via-[#0A0B0E]/70 to-[#0A0B0E]/30',
  },
};
