import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

const ThemeContext = createContext(null);
const portalFor = (path) => /^\/admin(?:\/|$)/.test(path) ? 'manager' : /^\/staff(?:\/|$)/.test(path) ? 'waiter' : 'customer';
const readTheme = (portal) => {
  try { return localStorage.getItem(`bt_${portal}_theme`) === 'dark' ? 'dark' : 'light'; }
  catch { return 'light'; }
};

export function ThemeProvider({ children }) {
  const { pathname } = useLocation();
  const portal = portalFor(pathname);
  const [themes, setThemes] = useState(() => Object.fromEntries(['manager', 'waiter', 'customer'].map((name) => [name, readTheme(name)])));
  const theme = themes[portal];
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.portal = portal;
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f5f7fc' : '#06070f');
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  }, [theme, portal]);
  const choose = (value) => {
    if (value !== 'light' && value !== 'dark') return;
    setThemes((current) => ({ ...current, [portal]: value }));
    try { localStorage.setItem(`bt_${portal}_theme`, value); } catch { /* Still works for this visit. */ }
  };
  return <ThemeContext.Provider value={{ theme, choose }}>{children}</ThemeContext.Provider>;
}

export function ThemeToggle() {
  const { theme, choose } = useContext(ThemeContext);
  return <div className="rounded-2xl border border-line/15 bg-tint/5 p-2">
    <div className="px-1 pb-2 text-xs font-semibold uppercase tracking-wider text-content/65">Appearance</div>
    <div className="grid grid-cols-2 gap-1" role="group" aria-label="Colour theme">
      {[['light', '☀', 'Light'], ['dark', '☾', 'Dark']].map(([value, icon, label]) => (
        <button key={value} type="button" aria-pressed={theme === value} onClick={() => choose(value)}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-bold transition ${theme === value ? 'theme-selected' : 'text-content/70 hover:bg-tint/10'}`}>
          <span className="text-lg" aria-hidden="true">{icon}</span>{label}
        </button>
      ))}
    </div>
  </div>;
}

export function ThemeIconToggle() {
  const { theme, choose } = useContext(ThemeContext);
  const label = `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`;
  return <button type="button" onClick={() => choose(theme === 'dark' ? 'light' : 'dark')} aria-label={label} title={label}
    className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line/20 bg-tint/10 text-xl text-content">
    <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
  </button>;
}
