export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface TelegramSafeAreaInset {
  top: number;
  bottom: number;
  left: number;
  right: number;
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
  isFullscreen?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  safeAreaInset?: Partial<TelegramSafeAreaInset>;
  contentSafeAreaInset?: Partial<TelegramSafeAreaInset>;
  ready: () => void;
  expand: () => void;
  requestFullscreen?: () => void;
  exitFullscreen?: () => void;
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  isVersionAtLeast?: (version: string) => boolean;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
  enableClosingConfirmation?: () => void;
  onEvent?: (eventType: string, callback: (payload?: unknown) => void) => void;
  offEvent?: (eventType: string, callback: (payload?: unknown) => void) => void;
  HapticFeedback?: TelegramHapticFeedback;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export const EXTERNAL_APP_URL = 'https://test1-drab-eta.vercel.app';

// Module-level guard so initial auto-fullscreen is never re-triggered on
// React StrictMode double-mounts, page/tab changes, or component re-renders.
let initialFullscreenAttempted = false;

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

export function getTelegramLanguageCode(): string | null {
  const code = getTelegramWebApp()?.initDataUnsafe?.user?.language_code;
  return code ? String(code).trim() : null;
}

export function getTelegramColorScheme(): 'light' | 'dark' | null {
  const tg = getTelegramWebApp();
  if (!tg || !isTelegramMiniApp()) return null;
  if (tg.colorScheme === 'light' || tg.colorScheme === 'dark') {
    return tg.colorScheme;
  }
  return null;
}

export function syncTelegramChromeTheme(theme: 'light' | 'dark'): void {
  const tg = getTelegramWebApp();
  if (!tg || !isTelegramMiniApp()) return;
  const bg = theme === 'dark' ? '#0A0B0E' : '#F4F6F9';
  try {
    tg.setHeaderColor?.(bg);
    tg.setBackgroundColor?.(bg);
    tg.setBottomBarColor?.(bg);
  } catch {
    // Ignore unsupported Telegram WebApp methods in older clients
  }
}

export function subscribeTelegramTheme(
  callback: (scheme: 'light' | 'dark') => void
): () => void {
  const tg = getTelegramWebApp();
  if (!tg || !isTelegramMiniApp()) return () => {};
  const handleThemeChanged = () => {
    const scheme = getTelegramColorScheme();
    if (scheme) callback(scheme);
  };
  tg.onEvent?.('themeChanged', handleThemeChanged);
  return () => {
    tg.offEvent?.('themeChanged', handleThemeChanged);
  };
}

/**
 * Distinguishes a real Telegram Mini App container from a regular browser
 * where telegram-web-app.js only exposes an empty stub (platform === 'unknown').
 */
export function isTelegramMiniApp(): boolean {
  const tg = getTelegramWebApp();
  if (!tg) return false;
  if (tg.initData && tg.initData.trim().length > 0) return true;
  return Boolean(tg.platform && tg.platform !== 'unknown');
}

function compareVersions(current: string, target: string): boolean {
  const a = current.split('.').map((n) => parseInt(n, 10) || 0);
  const b = target.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return true;
}

export function isTelegramBotApiAtLeast(version: string): boolean {
  const tg = getTelegramWebApp();
  if (!tg) return false;
  if (typeof tg.isVersionAtLeast === 'function') {
    try {
      return Boolean(tg.isVersionAtLeast(version));
    } catch {
      // Fall back to manual version string check
    }
  }
  if (typeof tg.version === 'string' && tg.version.trim()) {
    return compareVersions(tg.version.trim(), version);
  }
  return false;
}

export function isTelegramFullscreenSupported(): boolean {
  const tg = getTelegramWebApp();
  if (!tg || !isTelegramMiniApp()) return false;
  return isTelegramBotApiAtLeast('8.0') && typeof tg.requestFullscreen === 'function';
}

export function isTelegramFullscreenActive(): boolean {
  return Boolean(getTelegramWebApp()?.isFullscreen);
}

export function requestTelegramFullscreen(): boolean {
  const tg = getTelegramWebApp();
  if (!tg || !isTelegramFullscreenSupported()) return false;
  if (tg.isFullscreen) return true;
  try {
    tg.requestFullscreen?.();
    return true;
  } catch {
    return false;
  }
}

export function exitTelegramFullscreen(): boolean {
  const tg = getTelegramWebApp();
  if (!tg || typeof tg.exitFullscreen !== 'function') return false;
  if (!tg.isFullscreen) return false;
  try {
    tg.exitFullscreen();
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens an external URL in the system browser via Telegram.WebApp.openLink()
 * when running inside Telegram Mini App, preserving normal auth on the web.
 */
export function openExternalAppUrl(url: string = EXTERNAL_APP_URL): boolean {
  const tg = getTelegramWebApp();
  if (tg && isTelegramMiniApp() && typeof tg.openLink === 'function') {
    try {
      tg.openLink(url);
      return true;
    } catch {
      // Fall through to browser navigation
    }
  }
  return false;
}

function applySafeAreaInsets(tg: TelegramWebApp | null): void {
  const root = document.documentElement;
  const safe = tg?.safeAreaInset;
  const content = tg?.contentSafeAreaInset;

  const num = (val: unknown): number =>
    typeof val === 'number' && Number.isFinite(val) && val > 0 ? Math.round(val) : 0;

  root.style.setProperty('--tg-safe-top', `${num(safe?.top)}px`);
  root.style.setProperty('--tg-safe-bottom', `${num(safe?.bottom)}px`);
  root.style.setProperty('--tg-safe-left', `${num(safe?.left)}px`);
  root.style.setProperty('--tg-safe-right', `${num(safe?.right)}px`);

  root.style.setProperty('--tg-content-safe-top', `${num(content?.top)}px`);
  root.style.setProperty('--tg-content-safe-bottom', `${num(content?.bottom)}px`);
  root.style.setProperty('--tg-content-safe-left', `${num(content?.left)}px`);
  root.style.setProperty('--tg-content-safe-right', `${num(content?.right)}px`);
}

function applyViewportMetrics(tg: TelegramWebApp | null): void {
  const root = document.documentElement;

  const dynamicHeight =
    tg && typeof tg.viewportHeight === 'number' && tg.viewportHeight > 0
      ? tg.viewportHeight
      : window.innerHeight;
  const stableHeight =
    tg && typeof tg.viewportStableHeight === 'number' && tg.viewportStableHeight > 0
      ? tg.viewportStableHeight
      : dynamicHeight;

  root.style.setProperty('--tg-viewport-height', `${Math.round(dynamicHeight)}px`);
  root.style.setProperty('--tg-viewport-stable-height', `${Math.round(stableHeight)}px`);
  root.style.setProperty('--app-height', `${Math.round(stableHeight)}px`);
}

export interface InitTelegramOptions {
  onFullscreenChange?: (isFullscreen: boolean) => void;
  onFullscreenFailed?: (reason: string) => void;
}

export function initTelegramWebApp(options: InitTelegramOptions = {}): () => void {
  const tg = getTelegramWebApp();

  const handleViewportChanged = () => {
    applyViewportMetrics(tg);
    applySafeAreaInsets(tg);
  };

  const handleSafeAreaChanged = () => {
    applySafeAreaInsets(tg);
  };

  const handleFullscreenChanged = () => {
    applyViewportMetrics(tg);
    applySafeAreaInsets(tg);
    options.onFullscreenChange?.(Boolean(tg?.isFullscreen));
  };

  const handleFullscreenFailed = (payload?: unknown) => {
    // Keep app maximally expanded when fullscreen is denied or unsupported
    try {
      tg?.expand();
    } catch {
      // Ignore
    }
    applyViewportMetrics(tg);
    applySafeAreaInsets(tg);
    const errCode =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error?: unknown }).error ?? '')
        : '';
    options.onFullscreenFailed?.(errCode);
  };

  applyViewportMetrics(tg);
  applySafeAreaInsets(tg);

  if (tg) {
    try {
      tg.ready();
      tg.expand();
      const initialTheme: 'light' | 'dark' =
        typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
          ? 'dark'
          : tg.colorScheme === 'light'
            ? 'light'
            : 'dark';
      syncTelegramChromeTheme(initialTheme);
    } catch {
      // Ignore unsupported Telegram WebApp methods in older clients
    }

    tg.onEvent?.('viewportChanged', handleViewportChanged);
    tg.onEvent?.('safeAreaChanged', handleSafeAreaChanged);
    tg.onEvent?.('contentSafeAreaChanged', handleSafeAreaChanged);
    tg.onEvent?.('fullscreenChanged', handleFullscreenChanged);
    tg.onEvent?.('fullscreenFailed', handleFullscreenFailed);

    // Request fullscreen only once on initial load when Bot API >= 8.0 supports it
    if (
      isTelegramMiniApp() &&
      isTelegramFullscreenSupported() &&
      !initialFullscreenAttempted &&
      !tg.isFullscreen
    ) {
      initialFullscreenAttempted = true;
      try {
        tg.requestFullscreen?.();
      } catch {
        try {
          tg.expand();
        } catch {
          // Ignore
        }
      }
    }
  }

  window.addEventListener('resize', handleViewportChanged);

  return () => {
    tg?.offEvent?.('viewportChanged', handleViewportChanged);
    tg?.offEvent?.('safeAreaChanged', handleSafeAreaChanged);
    tg?.offEvent?.('contentSafeAreaChanged', handleSafeAreaChanged);
    tg?.offEvent?.('fullscreenChanged', handleFullscreenChanged);
    tg?.offEvent?.('fullscreenFailed', handleFullscreenFailed);
    window.removeEventListener('resize', handleViewportChanged);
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
