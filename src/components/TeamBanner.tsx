import type { ReactNode } from 'react';
import { TeamLogo } from './TeamLogo';

interface TeamBannerProps {
  name: string;
  tag: string;
  logoUrl: string | null;
  memberCount: number;
  mainCount: number;
  tournamentNote?: string;
  rightSlot?: ReactNode;
}

export function TeamBanner({
  name,
  tag,
  logoUrl,
  memberCount,
  mainCount,
  tournamentNote,
  rightSlot,
}: TeamBannerProps) {
  return (
    <section
      aria-label={`Команда ${name}`}
      className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111318] px-5 py-5 sm:px-7 sm:py-6 shadow-[0_14px_40px_rgba(0,0,0,0.42)] stagger-item"
    >
      {/* Adaptive subtle radial brand lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 90% at 8% 10%, var(--brand-glow), transparent 62%), radial-gradient(ellipse 50% 80% at 92% 95%, var(--brand-gradient), transparent 64%)',
        }}
      />

      {/* Minimalist esports geometric contour lines */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 180"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.07]"
      >
        <path
          d="M520 180 L650 0 M590 180 L720 0 M660 180 L790 0"
          stroke="var(--brand-accent)"
          strokeWidth="1"
          fill="none"
        />
        <path
          d="M0 140 L260 140 L310 90 L800 90"
          stroke="white"
          strokeWidth="1"
          fill="none"
        />
      </svg>

      {/* Bottom accent hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-[1px]"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, var(--brand-border) 30%, var(--brand-border) 70%, transparent 100%)',
        }}
      />

      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <TeamLogo
            name={name}
            tag={tag}
            logoUrl={logoUrl}
            sizeClass="w-14 h-14 sm:w-16 sm:h-16"
            textClass="text-xl sm:text-2xl"
            roundedClass="rounded-2xl"
          />
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F4F6F9] tracking-tight leading-[0.98] truncate">
              {name}
            </h1>
            <p className="text-xs sm:text-sm text-[#A6B0BF] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-mono-tabular brand-text font-medium">{tag}</span>
              <span aria-hidden="true" className="text-[#6B7482]">
                ·
              </span>
              <span className="font-mono-tabular">
                {mainCount}/5 основа
              </span>
              <span aria-hidden="true" className="text-[#6B7482]">
                ·
              </span>
              <span className="font-mono-tabular">
                {memberCount} {memberCount === 1 ? 'участник' : memberCount < 5 ? 'участника' : 'участников'}
              </span>
              {tournamentNote && (
                <>
                  <span aria-hidden="true" className="text-[#6B7482]">
                    ·
                  </span>
                  <span className="truncate max-w-[240px]">{tournamentNote}</span>
                </>
              )}
            </p>
          </div>
        </div>

        {rightSlot && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {rightSlot}
          </div>
        )}
      </div>
    </section>
  );
}
