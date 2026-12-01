import { ThemeIconToggle } from '../../components/ThemeContext.jsx';
import { Navigate } from 'react-router-dom';
import { useT } from '../../lib/i18n.jsx';
import { useTab } from '../../components/CustomerContext.jsx';
import { Aurora, LangToggle, OfflineBanner, Spinner } from '../../components/ui.jsx';
import ReportButton from '../../components/ReportButton.jsx';

export default function JoinWaiting() {
  const { t } = useT();
  const { tab, online } = useTab();
  if (tab === undefined) return <div className="grid min-h-screen place-items-center"><Aurora /><Spinner /></div>;
  if (tab === null) return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <Aurora />
      <div className="glass w-full max-w-sm rounded-4xl p-8">
        <h1 className="text-2xl font-black">{t('joinEnded')}</h1>
        <p className="mt-3 text-content/80">{t('joinEndedBody')}</p>
        <div className="mt-5"><div className="flex items-center justify-center gap-2"><ThemeIconToggle /><LangToggle /></div></div>
      </div>
    </div>
  );
  if (!tab.pending) return <Navigate to="/tab" replace />; // approved -> live tab

  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <Aurora />
      <OfflineBanner show={!online} text={t('offline')} />
      <div className="glass w-full max-w-sm rounded-4xl p-8 animate-rise">
        <div className="relative mx-auto grid h-28 w-28 place-items-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-violet-500/30" />
          <span className="absolute inset-3 rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 opacity-80 blur-md" />
          <span className="relative text-5xl">🔐</span>
        </div>
        <h1 className="mt-6 text-2xl font-black">{t('waitingTitle')}</h1>
        <p className="mt-2 text-content/80">{tab.host ? `${t('waitingFor')} ${tab.host} ${t('toApprove')}.` : t('waitingBody')}</p>
        {tab.host && <p className="mt-1 text-sm text-content/70">{t('waitingBody')}</p>}
        <div className="mt-6 flex flex-col items-center gap-1"><div className="flex items-center justify-center gap-2"><ThemeIconToggle /><LangToggle /></div><ReportButton className="mt-2" /></div>
      </div>
    </div>
  );
}
