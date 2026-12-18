import { createContext, useContext, useEffect, useState } from 'react';
const SiteContext = createContext({ name: 'Unwind', logo: '', platform: false });
export const useSite = () => useContext(SiteContext);
export function SiteProvider({ children }) {
  const [site, setSite] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    fetch('/api/site', { credentials: 'same-origin' }).then(async r => {
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || 'Unable to load this bar');
      if (active) { setSite(body); document.title = body.platform ? 'SmartSip · Superadmin' : body.name;
        document.querySelector('meta[name="apple-mobile-web-app-title"]').content = document.title; }
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, []);
  if (!site) return <main className="grid min-h-screen place-items-center p-6"><div className="glass max-w-md rounded-3xl p-8 text-center"><p role={error ? 'alert' : 'status'}>{error || 'Loading workspace…'}</p>{error && <button className="btn-primary mt-5" onClick={() => location.reload()}>Try again</button>}</div></main>;
  return <SiteContext.Provider value={site}>{children}</SiteContext.Provider>;
}
