// Deliberately network-only: never cache bills, tokens, QR codes or API responses.
// No skipWaiting: a new worker must not disrupt an active order or payment.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || event.request.mode !== 'navigate' ||
      url.origin !== self.location.origin || url.pathname.startsWith('/api') ||
      url.pathname.startsWith('/socket.io')) return;

  event.respondWith(fetch(event.request).catch(() => new Response(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bar Easy — Connection needed</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f7fc;color:#172033;font:18px system-ui}
main{max-width:360px;margin:24px;padding:28px;background:white;border-radius:24px;text-align:center}
h1{font-size:26px}p{line-height:1.6}button{font:inherit;background:#6d28d9;color:white;border:0;border-radius:12px;padding:14px 24px;cursor:pointer}
</style></head><body><main><h1>Connect to use Bar Easy</h1>
<p>Check your internet connection to view the latest orders and bills.</p>
<p>After reconnecting, check the order or payment status before trying an action again.</p>
<button onclick="location.reload()">Try again</button></main></body></html>`, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  })));
});
