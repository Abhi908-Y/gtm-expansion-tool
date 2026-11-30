'use client';
import { useEffect, useState } from 'react';

const KEY = 'gtm_theme';

/** A light/dark switch. With no choice saved it follows the system; pressing it saves the choice in this browser. */
export default function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    setDark(t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
  }, []);
  const flip = () => {
    const next = !dark;
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    try {
      localStorage.setItem(KEY, next ? 'dark' : 'light');
    } catch {
      /* private mode: the choice lasts until the page closes */
    }
    setDark(next);
  };
  return (
    <button type="button" role="switch" aria-checked={!!dark} aria-label="Dark mode" title={dark ? 'Switch to light mode' : 'Switch to dark mode'} className="btn sm ghost" onClick={flip} disabled={dark === null}>
      <span aria-hidden="true">{dark ? '☾' : '☀'}</span>
      <span className="small">{dark ? 'Dark' : 'Light'}</span>
    </button>
  );
}
