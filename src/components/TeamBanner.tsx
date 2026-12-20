import { useEffect, useState, type ReactNode } from 'react';
import { TeamLogo } from './TeamLogo';

interface TeamBannerProps {
  name: string;
  tag: string;
  logoUrl: string | null;
  bannerUrl?: string | null;
  memberCount: number;
  mainCount: number;
  tournamentNote?: string;
  rightSlot?: ReactNode;
}

export function TeamBanner({
  name,
  tag,
  logoUrl,
  bannerUrl,
  memberCount,
  mainCount,
  tournamentNote,
  rightSlot,
}: TeamBannerProps) {
  const [bannerFailed, setBannerFailed] = useState(false);

  useEffect(() => {
    setBannerFailed(false);
  }, [bannerUrl]);

  const showBanner = Boolean(bannerUrl) && !bannerFailed;

  return (
    <section
      aria-label={`Команда ${name}`}
      className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111318] px-5 py-5 sm:px-7 sm:py-6 shadow-[0_14px_40px_rgba(0,0,0,0.42)] stagger-item"
    >
      {/* Optional custom uploaded team banner */}
      {showBanner && (
        <>
          <img
            src={bannerUrl!}
            alt={`Баннер команды ${name}`}
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-45"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(10,11,14,0.92) 0%, rgba(17,19,24,0.72) 55%, rgba(10,11,14,0.88) 100%)',
            }}
          />
        </>
      )}

      {/* Adaptive subtle radial brand lighting (primary + secondary) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 62% 95% at 8% 10%, var(--brand-glow), transparent 64%), radial-gradient(ellipse 52% 85% at 94% 95%, var(--brand-gradient), transparent 66%)',
        }}
      />

      {/* Minimalist esports geometric contour lines */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 180"
        preserveAspectRatio="none"
        className={`pointer-events-none absolute inset-0 w-full h-full ${showBanner ? 'opacity-[0.04]' : 'opacity-[0.07]'}`}
      >
        <path
          d="M520 180 L650 0 M590 180 L720 0 M660 180 L790 0"
          stroke="var(--brand-accent)"
          strokeWidth="1"
          fill="none"
        />
        <path
          d="M0 140 L260 140 L310 90 L800 90"
          stroke="var(--brand-accent-secondary)"
          strokeWidth="1"
          fill="none"
        />
      </svg>

      {/* Bottom accent hairline with primary -> secondary gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-[1px]"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, var(--brand-accent) 28%, var(--brand-accent-secondary) 72%, transparent 100%)',
          opacity: 0.45,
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
            <p className="text-xs sm:text-sm text-[#B3BDCB] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-mono-tabular brand-text font-medium">{tag}</span>
              <span aria-hidden="true" className="text-[#6E7A8C]">
                ·
              </span>
              <span className="font-mono-tabular">
                {mainCount}/5 основа
              </span>
              <span aria-hidden="true" className="text-[#6E7A8C]">
                ·
              </span>
              <span className="font-mono-tabular">
                {memberCount}{' '}
                {memberCount === 1
                  ? 'участник'
                  : memberCount < 5
                    ? 'участника'
                    : 'участников'}
              </span>
              {tournamentNote && (
                <>
                  <span aria-hidden="true" className="text-[#6E7A8C]">
                    ·
                  </span>
                  <span className="truncate max-w-[260px]">{tournamentNote}</span>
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
