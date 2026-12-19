export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
}

interface TelegramHapticFeedback {
  impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
  notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  selectionChanged: () => void;
}

export interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramUser;
    start_param?: string;
  };
  version?: string;
  platform?: string;
  colorScheme?: 'light' | 'dark';
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
  enableClosingConfirmation?: () => void;
  onEvent?: (eventType: string, callback: () => void) => void;
  offEvent?: (eventType: string, callback: () => void) => void;
  HapticFeedback?: TelegramHapticFeedback;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function getTelegramInitData(): string {
  return getTelegramWebApp()?.initData?.trim() ?? '';
}

export function getTelegramStartParam(): string | null {
  const param = getTelegramWebApp()?.initDataUnsafe?.start_param;
  return param ? String(param).trim() : null;
}

export function initTelegramWebApp(): () => void {
  const tg = getTelegramWebApp();

  const applyViewportHeight = () => {
    const height =
      tg && typeof tg.viewportStableHeight === 'number' && tg.viewportStableHeight > 0
        ? tg.viewportStableHeight
        : tg && typeof tg.viewportHeight === 'number' && tg.viewportHeight > 0
          ? tg.viewportHeight
          : window.innerHeight;
    document.documentElement.style.setProperty('--app-height', `${Math.round(height)}px`);
  };

  applyViewportHeight();

  if (tg) {
    try {
      tg.ready();
      tg.expand();
      tg.setHeaderColor?.('#111214');
      tg.setBackgroundColor?.('#111214');
      tg.setBottomBarColor?.('#16181C');
    } catch {
      // Ignore unsupported Telegram WebApp methods in older clients
    }

    tg.onEvent?.('viewportChanged', applyViewportHeight);
  }

  window.addEventListener('resize', applyViewportHeight);

  return () => {
    tg?.offEvent?.('viewportChanged', applyViewportHeight);
    window.removeEventListener('resize', applyViewportHeight);
  };
}

export function getTelegramUserName(): string | null {
  const user = getTelegramWebApp()?.initDataUnsafe?.user;
  if (!user) return null;
  if (user.username) return user.username;
  return user.first_name || null;
}

export function hapticLight() {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred('light');
  } catch {
    // Non-Telegram browser fallback
  }
}

export function hapticSelect() {
  try {
    getTelegramWebApp()?.HapticFeedback?.selectionChanged();
  } catch {
    // Non-Telegram browser fallback
  }
}

export function hapticSuccess() {
  try {
    getTelegramWebApp()?.HapticFeedback?.notificationOccurred('success');
  } catch {
    // Non-Telegram browser fallback
  }
}
