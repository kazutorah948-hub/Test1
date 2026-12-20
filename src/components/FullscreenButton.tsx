import { useEffect, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import {
  exitTelegramFullscreen,
  getTelegramWebApp,
  isTelegramFullscreenActive,
  isTelegramFullscreenSupported,
  isTelegramMiniApp,
  requestTelegramFullscreen,
} from '../lib/telegram';
import { usePreferences } from '../contexts/PreferencesContext';

interface FullscreenButtonProps {
  onError?: (msg: string) => void;
  size?: 'default' | 'compact';
  className?: string;
}

type FullscreenMode = 'none' | 'telegram' | 'browser';

export function FullscreenButton({
  onError,
  size = 'default',
  className = '',
}: FullscreenButtonProps) {
  const { t } = usePreferences();
  const [mode, setMode] = useState<FullscreenMode>('none');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const inTg = isTelegramMiniApp();
    const tg = getTelegramWebApp();

    if (inTg && isTelegramFullscreenSupported()) {
      setMode('telegram');
      setIsFullscreen(isTelegramFullscreenActive());

      const handleTgChange = () => {
        setIsFullscreen(isTelegramFullscreenActive());
      };
      const handleTgFailed = () => {
        setIsFullscreen(isTelegramFullscreenActive());
      };

      tg?.onEvent?.('fullscreenChanged', handleTgChange);
      tg?.onEvent?.('fullscreenFailed', handleTgFailed);
      return () => {
        tg?.offEvent?.('fullscreenChanged', handleTgChange);
        tg?.offEvent?.('fullscreenFailed', handleTgFailed);
      };
    }

    const doc = document as Document & {
      webkitFullscreenEnabled?: boolean;
      webkitFullscreenElement?: Element | null;
    };
    const canBrowserFullscreen =
      !inTg && Boolean(document.fullscreenEnabled || doc.webkitFullscreenEnabled);

    if (!canBrowserFullscreen) {
      setMode('none');
      return;
    }

    setMode('browser');
    const sync = () => {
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

  if (mode === 'none') return null;

  const toggleFullscreen = async () => {
    if (mode === 'telegram') {
      if (isTelegramFullscreenActive()) {
        exitTelegramFullscreen();
      } else {
        const ok = requestTelegramFullscreen();
        if (!ok) {
          onError?.(t('nav.fullscreenUnavailable'));
        }
      }
      return;
    }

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
      onError?.(t('nav.fullscreenUnavailable'));
    }
  };

  const sizeClass =
    size === 'compact'
      ? 'h-9 w-9 rounded-xl bg-surface-elevated border border-line hover:border-line-strong'
      : 'glass-nav h-12 w-12 rounded-2xl hover:border-line-strong';

  const label = isFullscreen ? t('nav.fullscreenExit') : t('nav.fullscreenEnter');

  return (
    <button
      type="button"
      onClick={toggleFullscreen}
      aria-label={label}
      title={label}
      className={`flex items-center justify-center text-ink-muted hover:text-ink transition-colors cursor-pointer shrink-0 ${sizeClass} ${className}`}
    >
      {isFullscreen ? (
        <Minimize2 className="w-4 h-4 brand-text" />
      ) : (
        <Maximize2 className="w-4 h-4" />
      )}
    </button>
  );
}
