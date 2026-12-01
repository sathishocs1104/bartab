import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

const ThemeContext = createContext(null);
const KEY = 'bt_manager_theme';

export function ThemeProvider({ children }) {
  const { pathname } = useLocation();
  const [managerTheme, setManagerTheme] = useState(() => {
    try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; }
    catch { return 'light'; }
  });
  // Customer/waiter portals always use light, independent of the manager's choice.
  const theme = pathname.startsWith('/admin/') ? managerTheme : 'light';
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f5f7fc' : '#06070f');
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  }, [theme]);
  const choose = (value) => {
    if (value !== 'light' && value !== 'dark') return;
    setManagerTheme(value);
    try { localStorage.setItem(KEY, value); } catch { /* Still works for this visit. */ }
  };
  return <ThemeContext.Provider value={{ theme, managerTheme, choose }}>{children}</ThemeContext.Provider>;
}

export function ManagerThemeToggle() {
  const { managerTheme, choose } = useContext(ThemeContext);
  return <div className="rounded-2xl border border-line/15 bg-tint/5 p-2">
    <div className="px-1 pb-2 text-xs font-semibold uppercase tracking-wider text-content/65">Appearance</div>
    <div className="grid grid-cols-2 gap-1" role="group" aria-label="Manager colour theme">
      {[['light', '☀', 'Light'], ['dark', '☾', 'Dark']].map(([value, icon, label]) => (
        <button key={value} type="button" aria-pressed={managerTheme === value} onClick={() => choose(value)}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-bold transition ${managerTheme === value ? 'theme-selected' : 'text-content/70 hover:bg-tint/10'}`}>
          <span className="text-lg" aria-hidden="true">{icon}</span>{label}
        </button>
      ))}
    </div>
  </div>;
}
