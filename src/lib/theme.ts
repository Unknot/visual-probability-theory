const STORAGE_KEY = 'vp-theme';

export type ThemeMode = 'light' | 'dark';

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function getTheme(): ThemeMode {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

export function isDarkTheme(): boolean {
  return getTheme() === 'dark';
}

function applyThemeToDOM(mode: ThemeMode, storedOverride: ThemeMode | null): void {
  if (mode === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = storedOverride ?? 'light dark';
  }
  window.dispatchEvent(new CustomEvent<ThemeMode>('themechange', { detail: mode }));
}

export function setTheme(next: ThemeMode): void {
  const sys = getSystemTheme();
  let stored: ThemeMode | null = null;
  try {
    if (next === sys) {
      localStorage.removeItem(STORAGE_KEY);
      stored = null;
    } else {
      localStorage.setItem(STORAGE_KEY, next);
      stored = next;
    }
  } catch {
    stored = next;
  }
  applyThemeToDOM(next, stored);
}

export function toggleTheme(): ThemeMode {
  const next: ThemeMode = isDarkTheme() ? 'light' : 'dark';
  setTheme(next);
  return next;
}

export function initThemeSync(): void {
  const syncFromStorageOrSystem = () => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch {
      saved = null;
    }
    if (saved === 'dark' || saved === 'light') {
      applyThemeToDOM(saved, saved);
    } else {
      applyThemeToDOM(getSystemTheme(), null);
    }
  };

  window.addEventListener('storage', (ev) => {
    if (ev.key === STORAGE_KEY) {
      syncFromStorageOrSystem();
    }
  });

  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(STORAGE_KEY);
      } catch {
        saved = null;
      }
      if (saved !== 'dark' && saved !== 'light') {
        applyThemeToDOM(getSystemTheme(), null);
      }
    };
    mq.addEventListener('change', onSystemChange);
  }
}

export function onThemeChange(handler: (mode: ThemeMode) => void): () => void {
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<ThemeMode>;
    handler(custom.detail ?? getTheme());
  };
  window.addEventListener('themechange', listener);
  return () => window.removeEventListener('themechange', listener);
}

export function prefersReducedMotion(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
}
