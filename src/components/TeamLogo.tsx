import { useState } from 'react';

interface TeamLogoProps {
  name: string;
  tag: string;
  logoUrl: string | null;
  sizeClass?: string;
  textClass?: string;
}

export function TeamLogo({
  name,
  tag,
  logoUrl,
  sizeClass = 'w-8 h-8',
  textClass = 'text-xs',
}: TeamLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const safeSrc =
    logoUrl &&
    (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(logoUrl) ||
      /^https?:\/\//i.test(logoUrl))
      ? logoUrl
      : null;

  if (safeSrc && !imgFailed) {
    return (
      <img
        src={safeSrc}
        alt={`Логотип ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-[4px] object-cover border border-[#292D34] bg-[#181A1E] shrink-0`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} rounded-[4px] bg-[#1F2228] border border-[#343942] flex items-center justify-center font-display font-bold tracking-tight text-[#B4FF39] shrink-0 select-none ${textClass}`}
    >
      {(tag || name).slice(0, 2).toUpperCase()}
    </div>
  );
}
