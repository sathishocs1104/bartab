let installPrompt = null;
const notify = () => window.dispatchEvent(new Event('bareasy:install'));
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  notify();
});
window.addEventListener('appinstalled', () => { installPrompt = null; notify(); });

export const canInstall = () => !!installPrompt;
export async function installApp() {
  const prompt = installPrompt;
  if (!prompt) return;
  installPrompt = null;
  notify();
  await prompt.prompt();
  await prompt.userChoice;
}

if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .catch((error) => console.warn('Bar Easy app registration failed:', error));
  });
}
