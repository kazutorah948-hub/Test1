import { useEffect, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';

interface FullscreenButtonProps {
  onError?: (msg: string) => void;
  size?: 'default' | 'compact';
  className?: string;
}

export function FullscreenButton({
  onError,
  size = 'default',
  className = '',
}: FullscreenButtonProps) {
  const [supported, setSupported] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const canFullscreen =
      typeof document !== 'undefined' &&
      Boolean(
        document.fullscreenEnabled ||
          (document as Document & { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled
      );
    setSupported(canFullscreen);

    const sync = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };

    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  if (!supported) return null;

  const toggleFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else {
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        }
      }
    } catch {
      onError?.('Браузер ограничил переход в полноэкранный режим (нажмите F11)');
    }
  };

  const sizeClass =
    size === 'compact'
      ? 'h-8 w-8 rounded-lg hover:bg-white/[0.06]'
      : 'glass-nav h-12 w-12 rounded-2xl hover:border-white/20';

  return (
    <button
      type="button"
      onClick={toggleFullscreen}
      aria-label={isFullscreen ? 'Выйти из полного экрана' : 'На весь экран'}
      title={isFullscreen ? 'Выйти из полного экрана (Esc)' : 'На весь экран'}
      className={`flex items-center justify-center text-[#A6B0BF] hover:text-[#F4F6F9] transition-colors cursor-pointer shrink-0 ${sizeClass} ${className}`}
    >
      {isFullscreen ? (
        <Minimize2 className="w-4 h-4 brand-text" />
      ) : (
        <Maximize2 className="w-4 h-4" />
      )}
    </button>
  );
}
