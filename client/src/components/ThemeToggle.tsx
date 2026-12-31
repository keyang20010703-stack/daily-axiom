import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const STORAGE_KEY = 'scotch_theme';

function readInitialDark(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

export const ThemeToggle: React.FC = () => {
  const [isDark, setIsDark] = useState<boolean>(readInitialDark);

  useEffect(() => {
    const syncFromStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const nextDark = e.newValue === 'dark';
      document.documentElement.classList.toggle('dark', nextDark);
      document.documentElement.style.colorScheme = nextDark ? 'dark' : 'light';
      setIsDark(nextDark);
    };
    window.addEventListener('storage', syncFromStorage);
    return () => window.removeEventListener('storage', syncFromStorage);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    document.documentElement.classList.toggle('dark', nextDark);
    document.documentElement.style.colorScheme = nextDark ? 'dark' : 'light';
    setIsDark(nextDark);
    try {
      localStorage.setItem(STORAGE_KEY, nextDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  return (
    <button
      type="button"
      className="btn btn-outline btn-sm theme-toggle-btn"
      style={{ padding: '6px 9px', flexShrink: 0 }}
      onClick={toggleTheme}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-pressed={isDark}
    >
      {isDark ? <Sun size={15} color="#F5B841" /> : <Moon size={15} />}
    </button>
  );
};
