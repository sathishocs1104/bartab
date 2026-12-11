import { prisma } from '../db.js';
import { config } from '../config.js';
export const defaults = { gstEnabled: false, gstRate: 0, vatEnabled: false, vatRate: 0, upiId: config.upiId, showPricesInCustomerApp: true, printerIp: '', printerPort: 9100, printerWidth: 80 };
export async function getBillingSettings(db = prisma) {
  const row = await db.billingSettings.findUnique({ where: { id: 'default' } });
  if (!row) return { ...defaults, upiId: config.upiId };
  const { id, ...settings } = row;
  return { ...settings, upiId: settings.upiId || config.upiId };
}
