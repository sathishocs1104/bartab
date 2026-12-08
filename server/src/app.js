import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { errorHandler } from './errors.js';
import customer from './routes/customer.js';
import staff from './routes/staff.js';
import manager from './routes/manager.js';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Permissions-Policy': 'camera=(self), geolocation=()' });
    next();
  });
  app.use(express.json({ limit: '20kb' }));
  app.use(cookieParser());
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api', customer, staff, manager);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  // One host: serve the built React app (same origin => cookies, sockets and https just work).
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use('/images', express.static(path.join(dist, 'images'), { maxAge: '7d' }));
    app.use('/icons', express.static(path.join(dist, 'icons'), { maxAge: '7d' }));
    app.use(express.static(dist, { maxAge: 0 }));
    app.get(/^\/(?!api\/|socket\.io\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
