import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { platformDb } from '../db.js';
import { currentTenant } from '../tenantContext.js';

async function branding() {
  const context = currentTenant();
  if (context?.bar) return await platformDb.bar.findUniqueOrThrow({
    where: { id: context.bar.id }, select: { name: true, logo: true },
  });
  return { name: context?.platform ? 'SmartSip · Superadmin' : 'Unwind', logo: '' };
}
const version = bar => createHash('sha256').update(`${bar.name}\n${bar.logo || ''}`).digest('hex').slice(0, 16);
const iconUrl = (bar, size) => `/api/pwa/icon/${size}.png?v=${version(bar)}`;
export function manifestFor(bar) {
  return {
    // Relative IDs resolve against each origin, keeping installs separate and stable across renames.
    id: '/', name: bar.name, short_name: bar.name,
    description: 'Tables, orders, customer verification and bar management.',
    lang: 'en', start_url: '/staff/login', scope: '/', display: 'standalone',
    background_color: '#f5f7fc', theme_color: '#f5f7fc',
    icons: [192, 512].map(size => ({ src: iconUrl(bar, size), sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
  };
}
export async function pwaManifest(_req, res) {
  res.set('Cache-Control', 'no-store').type('application/manifest+json').send(JSON.stringify(manifestFor(await branding())));
}
const escapeHtml = value => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export async function renderIcon(bar, size) {
  const match = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(bar.logo || '');
  // Bars without an uploaded logo get a name-based icon instead of another bar's logo.
  const initial = escapeHtml(Array.from(bar.name.trim())[0] || 'B');
  const source = match ? Buffer.from(match[1], 'base64') : Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" rx="96" fill="#172033"/><text x="256" y="340" text-anchor="middle" font-family="sans-serif" font-size="300" fill="white">${initial}</text></svg>`);
  return sharp(source, { limitInputPixels: 25000000 }).rotate().resize(size, size, { fit: 'contain', background: '#f5f7fc' }).png().toBuffer();
}
export async function pwaIcon(req, res) {
  const size = Number(req.params.size);
  if (![180, 192, 512].includes(size)) return res.status(404).end();
  res.set('Cache-Control', 'no-store').type('png').send(await renderIcon(await branding(), size));
}
export async function brandedHtml(html) {
  const bar = await branding();
  return html.replace('<title>Unwind</title>', () => `<title>${escapeHtml(bar.name)}</title>`)
    .replace('name="apple-mobile-web-app-title" content="Unwind"', () => `name="apple-mobile-web-app-title" content="${escapeHtml(bar.name)}"`)
    .replace('/api/pwa/icon/180.png', iconUrl(bar, 180));
}
