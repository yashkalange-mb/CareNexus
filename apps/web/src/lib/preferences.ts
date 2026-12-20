/**
 * Non-sensitive UI preferences persisted in localStorage. Nothing about the user, their session or any patient is
 * ever stored here — only presentation choices that are safe to keep on a shared device.
 */
const KEYS = {
  theme: 'carenexus.theme',
  sidebarCollapsed: 'carenexus.sidebar-collapsed',
} as const;

export type ThemePreference = 'light' | 'dark' | 'system';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode, quota): the preference simply is not remembered */
  }
}

export const preferences = {
  theme(): ThemePreference {
    const v = read(KEYS.theme);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  },
  setTheme(value: ThemePreference) {
    write(KEYS.theme, value);
  },
  sidebarCollapsed(): boolean {
    return read(KEYS.sidebarCollapsed) === 'true';
  },
  setSidebarCollapsed(value: boolean) {
    write(KEYS.sidebarCollapsed, String(value));
  },
};
