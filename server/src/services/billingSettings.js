import { prisma } from '../db.js';
export const defaults = { gstEnabled: false, gstRate: 0, vatEnabled: false, vatRate: 0 };
export async function getBillingSettings(db = prisma) {
  const row = await db.billingSettings.findUnique({ where: { id: 'default' } });
  if (!row) return defaults;
  const { id, ...settings } = row;
  return settings;
}
