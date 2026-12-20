import { useEffect, useState } from 'react';

interface TeamLogoProps {
  name: string;
  tag: string;
  logoUrl: string | null;
  sizeClass?: string;
  textClass?: string;
  roundedClass?: string;
}

export function TeamLogo({
  name,
  tag,
  logoUrl,
  sizeClass = 'w-9 h-9',
  textClass = 'text-xs',
  roundedClass = 'rounded-xl',
}: TeamLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const safeSrc =
    logoUrl &&
    (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(logoUrl) ||
      /^https?:\/\//i.test(logoUrl))
      ? logoUrl
      : null;

  if (safeSrc && !imgFailed) {
    return (
      <div
        className={`${sizeClass} ${roundedClass} overflow-hidden border border-line bg-surface-elevated shrink-0 shadow-[0_6px_18px_rgba(0,0,0,0.14)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.32)]`}
      >
        <img
          src={safeSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} ${roundedClass} brand-soft-bg brand-border brand-text border flex items-center justify-center font-display font-bold tracking-tight shrink-0 select-none ${textClass}`}
    >
      {(tag || name || 'TM').slice(0, 2).toUpperCase()}
    </div>
  );
}
