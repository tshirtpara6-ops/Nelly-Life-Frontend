import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'neyli-theme';

/* Dark / light theme — copied from the gateway (fixed/src/useTheme.ts).
   - Light is the default face: on a first visit there is no stored choice
     and the page stays light. Dark applies ONLY when the visitor chose it
     before (stored in localStorage) — the tiny inline script in index.html
     adds the `dark` class to <html> before first paint, so there is no
     white flash for returning dark-mode visitors.
   - The toggle flips the `dark` class on <html> (Tailwind v4 class-based
     dark mode, see @custom-variant in index.css) and persists the choice. */
export function useTheme(): { dark: boolean; toggleTheme: () => void } {
  const [dark, setDark] = useState<boolean>(
    () =>
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'),
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Private mode etc. — the theme just won't persist.
    }
  }, [dark]);

  const toggleTheme = useCallback(() => setDark((d) => !d), []);
  return { dark, toggleTheme };
}
