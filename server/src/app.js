import { pwaManifest, pwaIcon, brandedHtml } from './services/pwa.js';
import { platformDb } from './db.js';
import { asyncHandler } from './errors.js';
import platform from './routes/platform.js';
import { resolveTenant, barOnly, baseHost } from './middleware/tenant.js';
import { currentTenant } from './tenantContext.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { errorHandler } from './errors.js';
import customer from './routes/customer.js';
import staff from './routes/staff.js';
import manager from './routes/manager.js';
import printers from './routes/printers.js';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Permissions-Policy': 'camera=(self), geolocation=()' });
    next();
  });
  app.use('/api/platform/bars', express.json({ limit: '450kb' }));
  app.use(express.json({ limit: '20kb' }));
  app.use(cookieParser());
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/manifest.webmanifest', resolveTenant, barOnly, asyncHandler(pwaManifest));
  app.use('/api', resolveTenant);
  app.get('/api/pwa/icon/:size.png', barOnly, asyncHandler(pwaIcon));
  app.get('/api/site', asyncHandler(async (_req, res) => {
    const context = currentTenant();
    const branding = context?.bar ? await platformDb.bar.findUnique({ where: { id: context.bar.id }, select: { logo: true } }) : null;
    res.set('Cache-Control', 'no-store').json({ platform: !!context?.platform, ...(context?.platform && { barBaseDomain: baseHost() }), passwordLogin: false, name: context?.bar?.name || 'Unwind', logo: branding?.logo || '' });
  }));
  app.use('/api/platform', platform);
  app.use('/api', barOnly, customer, staff, manager, printers);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  // One host: serve the built React app (same origin => cookies, sockets and https just work).
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use('/images', express.static(path.join(dist, 'images'), { maxAge: '7d' }));
    app.use('/icons', express.static(path.join(dist, 'icons'), { maxAge: '7d' }));
    const staticFiles = express.static(dist, { maxAge: 0, index: false });
    app.use((req, res, next) => req.path === '/index.html' ? next() : staticFiles(req, res, next));
    app.get(/^\/(?!api\/|socket\.io\/).*/, resolveTenant, asyncHandler(async (_req, res) => {
      res.set('Cache-Control', 'no-store').type('html').send(await brandedHtml(fs.readFileSync(path.join(dist, 'index.html'), 'utf8')));
    }));
  }
  app.use(errorHandler);
  return app;
}
