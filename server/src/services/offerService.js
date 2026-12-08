import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError } from '../errors.js';
import { lockMenu } from './menuService.js';
import { audit } from './audit.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === value;
}, 'Choose a valid calendar date');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const offerSchema = z.object({
  name: z.string().trim().min(1).max(80), kind: z.enum(['PERCENT', 'BOGO']), percent: z.number().int().min(0).max(100),
  buyQty: z.number().int().min(1).max(49).default(1), freeQty: z.number().int().min(1).max(49).default(1),
  active: z.boolean(), startDate: date, endDate: date, weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  allDay: z.boolean(), startTime: time, endTime: time, scope: z.enum(['ITEMS', 'CATEGORIES']),
  menuItemIds: z.array(z.string().min(1)).max(2000), categories: z.array(z.string().min(1)).max(100),
}).strict().superRefine((data, ctx) => {
  const issue = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (data.endDate < data.startDate) issue('endDate', 'End date must be on or after start date');
  if (!data.allDay && data.startTime === data.endTime) issue('endTime', 'Choose different times or use All day');
  if (data.kind === 'PERCENT' && data.percent < 1) issue('percent', 'Discount must be 1–100%');
  if (data.kind === 'BOGO' && data.buyQty + data.freeQty > 50) issue('freeQty', 'Buy and free quantities together must be 50 or fewer');
  if (data.kind === 'BOGO' && data.percent !== 0) issue('percent', 'BOGO uses a free item, not a percentage');
  if (data.scope === 'ITEMS' ? !data.menuItemIds.length || data.categories.length : !data.categories.length || data.menuItemIds.length) issue('scope', 'Select items OR categories');
  if (new Set(data.weekdays).size !== data.weekdays.length) issue('weekdays', 'Choose each day only once');
});

export function isOfferActive(offer, now = new Date()) {
  if (!offer.active) return false;
  const local = new Date(+now + 330 * 60000);
  const clock = local.toISOString().slice(11, 16);
  if (!offer.allDay) {
    if (offer.startTime < offer.endTime) {
      if (clock < offer.startTime || clock >= offer.endTime) return false;
    } else {
      if (clock >= offer.endTime && clock < offer.startTime) return false;
      if (clock < offer.endTime) local.setUTCDate(local.getUTCDate() - 1);
    }
  }
  const day = local.toISOString().slice(0, 10);
  return day >= offer.startDate && day <= offer.endDate && offer.weekdays.includes(local.getUTCDay());
}
export const offerLabel = offer => offer.kind === 'BOGO' ? `Buy ${offer.buyQty ?? 1} Get ${offer.freeQty ?? 1} free` : `${offer.percent}% OFF`;
export const matchesOffer = (offer, menu) => offer.scope === 'ITEMS' ? offer.menuItemIds.includes(menu.id) : offer.categories.includes(menu.category);
export function bestOffer(offers, menu, price, qty, now = new Date()) {
  return offers.filter(offer => isOfferActive(offer, now) && matchesOffer(offer, menu)).map(offer => ({
    offer, discount: offer.kind === 'BOGO' ? Math.floor(qty / ((offer.buyQty ?? 1) + (offer.freeQty ?? 1))) * (offer.freeQty ?? 1) * price : Math.round(price * qty * offer.percent / 100),
  })).sort((a, b) => b.discount - a.discount || a.offer.id.localeCompare(b.offer.id))[0] || null;
}
export const lineAmount = item => item.priceSnapshot * item.qty - (item.discountSnapshot || 0);
export const publicPricing = item => ({ amount: lineAmount(item), discount: item.discountSnapshot || 0, offer: item.offerSnapshot || null });

export async function saveOffer(manager, input, id, version) {
  return prisma.$transaction(async tx => {
    await lockMenu(tx);
    const previous = id ? await tx.offer.findUnique({ where: { id } }) : null;
    if (id && !previous) throw new HttpError(404, 'Offer not found');
    if (previous && previous.version !== version) throw new HttpError(409, 'Offer changed. Reload before saving.');
    const base = previous && Object.fromEntries(Object.keys(offerSchema._def.schema.shape).map(key => [key, previous[key]]));
    const data = offerSchema.parse(previous ? { ...base, ...input } : input);
    if (data.scope === 'ITEMS' && await tx.menuItem.count({ where: { id: { in: data.menuItemIds } } }) !== new Set(data.menuItemIds).size) throw new HttpError(400, 'One or more selected items no longer exist');
    if (data.scope === 'CATEGORIES' && await tx.menuCategory.count({ where: { name: { in: data.categories } } }) !== new Set(data.categories).size) throw new HttpError(400, 'One or more selected categories no longer exist');
    const saved = previous ? await tx.offer.update({ where: { id }, data: { ...data, version: { increment: 1 } } }) : await tx.offer.create({ data });
    await audit(tx, { actorType: 'MANAGER', actorId: manager.id, action: previous ? 'OFFER_UPDATED' : 'OFFER_CREATED', data: { offerId: saved.id, before: previous, after: saved } });
    return saved;
  });
}

// Quote same serving/price together. BOGO rows are grouped at send so they cannot be cancelled half-paid/half-free.
export async function quoteDraft(items, db = prisma, now = new Date()) {
  const [offers, menu] = await Promise.all([db.offer.findMany({ where: { active: true } }), db.menuItem.findMany({ where: { id: { in: [...new Set(items.map(i => i.menuItemId))] } } })]);
  const groups = new Map();
  for (const item of items.filter(i => i.status === 'PENDING').sort((a,b) => a.id.localeCompare(b.id))) {
    const key = JSON.stringify([item.menuItemId, item.priceSnapshot, item.nameSnapshot, item.typeSnapshot]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const lines = [];
  for (const group of groups.values()) {
    const qty = group.reduce((sum, i) => sum + i.qty, 0), first = group[0];
    const entry = menu.find(m => m.id === first.menuItemId);
    const best = entry && bestOffer(offers, entry, first.priceSnapshot, qty, now);
    const snapshot = best ? { id: best.offer.id, version: best.offer.version, name: best.offer.name, kind: best.offer.kind, percent: best.offer.percent, buyQty: best.offer.buyQty ?? 1, freeQty: best.offer.freeQty ?? 1, label: offerLabel(best.offer) } : null;
    if (best?.offer.kind === 'BOGO') lines.push({ ...first, qty, sourceIds: group.map(i => i.id), discountSnapshot: best.discount, offerSnapshot: snapshot });
    else for (const item of group) lines.push({ ...item, sourceIds: [item.id], discountSnapshot: best ? Math.round(item.priceSnapshot * item.qty * best.offer.percent / 100) : 0, offerSnapshot: snapshot });
  }
  const quote = crypto.createHash('sha256').update(JSON.stringify(lines.map(i => [i.sourceIds, i.qty, i.priceSnapshot, i.discountSnapshot, i.offerSnapshot]))).digest('hex');
  return { lines, quote, hasOffers: lines.some(i => i.offerSnapshot), total: lines.reduce((sum, i) => sum + lineAmount(i), 0), discount: lines.reduce((sum, i) => sum + i.discountSnapshot, 0) };
}

export async function freezeDraft(tx, pricing, staff, roundId, now) {
  for (const line of pricing.lines) {
    await tx.orderItem.update({ where: { id: line.id }, data: { qty: line.qty, discountSnapshot: line.discountSnapshot, ...(line.offerSnapshot && { offerSnapshot: { ...line.offerSnapshot, lockedAt: now.toISOString() } }) } });
    if (line.sourceIds.length > 1) {
      await tx.orderItem.updateMany({ where: { id: { in: line.sourceIds.slice(1) } }, data: { status: 'VOIDED' } });
      await audit(tx, { actorType: 'STAFF', actorId: staff.id, action: 'OFFER_LINES_GROUPED', data: { roundId, itemId: line.id, sourceIds: line.sourceIds, qty: line.qty } });
    }
    if (line.offerSnapshot) await audit(tx, { actorType: 'STAFF', actorId: staff.id, action: 'OFFER_APPLIED', data: { roundId, itemId: line.id, qty: line.qty, discount: line.discountSnapshot, offer: line.offerSnapshot } });
  }
}
