import { useCallback, useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'neyli-theme';

/* Dark / light theme.
   - The admin's Default Theme setting (P2-21, Settings → সাইট ডিজাইন)
     decides the FIRST-VISIT look: 'light' unless the setting is 'dark'.
   - A visitor's own stored choice ('neyli-theme') ALWAYS overrides the
     setting — and only an explicit toggle by the visitor is written to
     storage, so a theme applied from the setting is never persisted: if
     Jaber later changes the default, first-time visitors get the new one.
   - The tiny inline script in index.html still applies a stored choice
     before first paint, so there is no white flash for returning
     dark-mode visitors. With defaultTheme='dark' a first visit may
     briefly render light until the settings fetch lands — accepted.
   - The toggle flips the `dark` class on <html> (Tailwind v4 class-based
     dark mode, see @custom-variant in index.css) and persists the choice. */
export function useTheme(defaultTheme: 'light' | 'dark' = 'light'): {
  dark: boolean;
  toggleTheme: () => void;
} {
  const [dark, setDark] = useState<boolean>(
    () =>
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'),
  );
  // True only after the visitor toggles the theme themselves — the only
  // writes to storage happen then (see the effect below).
  const explicitChoiceRef = useRef(false);

  // First-visit default from the admin setting: applies only when the
  // visitor has no stored choice. Runs again when the setting arrives
  // (the settings fetch lands after first paint).
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      // Private mode etc. — fall through to the setting.
    }
    if (stored === null) setDark(defaultTheme === 'dark');
  }, [defaultTheme]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    if (!explicitChoiceRef.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Private mode etc. — the theme just won't persist.
    }
  }, [dark]);

  const toggleTheme = useCallback(() => {
    explicitChoiceRef.current = true;
    setDark((d) => !d);
  }, []);
  return { dark, toggleTheme };
}
