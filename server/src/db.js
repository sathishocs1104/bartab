import { PrismaClient } from '@prisma/client';
import { currentTenant } from './tenantContext.js';

// The platform catalogue and original bar remain in the original database schema.
export const platformDb = new PrismaClient();
const clients = new Map();
export function tenantDb(schemaName) {
  if (schemaName === 'public') return platformDb;
  if (!/^bar_[a-f0-9]{24}$/.test(schemaName)) throw new Error('Invalid bar schema');
  if (!clients.has(schemaName)) {
    const url = new URL(process.env.DATABASE_URL);
    url.searchParams.set('schema', schemaName);
    url.searchParams.set('connection_limit', '2');
    clients.set(schemaName, new PrismaClient({ datasources: { db: { url: url.toString() } } }));
  }
  return clients.get(schemaName);
}
// Existing services and transactions automatically use the request's isolated database.
export const prisma = new Proxy({}, {
  get(_target, key) {
    const db = currentTenant()?.db || platformDb;
    const value = db[key];
    return typeof value === 'function' ? value.bind(db) : value;
  },
});
