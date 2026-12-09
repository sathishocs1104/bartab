import { prisma } from '../db.js';
import { lineAmount } from './offerService.js';
import { indiaDate, indiaWeekday } from './predictionService.js';

const DAY = 86_400_000;
const OFFSET = 330 * 60_000; // Asia/Kolkata (+05:30)
const PAID = ['CASH', 'UPI', 'CARD'];

function indiaHour(date) {
  return new Date(+date + OFFSET).getUTCHours();
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function customerIdentity(s) {
  const phone = s.booking?.customerPhone?.trim().replace(/\s+/g, '') || '';
  const name = s.booking?.customerName?.trim() || s.members?.find((m) => m.isOwner)?.name?.trim() || '';
  const device = s.ownerDeviceId && s.ownerDeviceId !== 'staff-pos' ? s.ownerDeviceId : '';
  const key = phone ? `phone:${phone}` : name ? `name:${name.toLowerCase()}` : device ? `device:${device}` : null;
  return {
    key,
    name: name || (phone ? `Guest (${phone.slice(-4)})` : 'Walk-in Guest'),
    phone: phone || null,
    identified: Boolean(phone || name),
  };
}

export function computeBusinessInsights({
  sessions = [],
  menuItems = [],
  menuCategories = [],
  offers = [],
  tables = [],
  lookbackDays = 90,
  now = new Date(),
}) {
  const menuById = new Map(menuItems.map((m) => [m.id, m]));
  const catTypeByName = new Map(menuCategories.map((c) => [c.name.toLowerCase(), c.type]));
  const tableById = new Map(tables.map((t) => [t.id, t]));

  const cutoffMs = +now - lookbackDays * DAY;
  const recentSessions = sessions.filter((s) => {
    const ts = +new Date(s.closedAt || s.createdAt);
    return Number.isFinite(ts) && ts >= cutoffMs && ts <= +now;
  });

  // 1. Peak-hour & staffing planner (24 hours IST)
  const hours = Array.from({ length: 24 }, (_, h) => ({
    hour: h,
    label: `${String(h).padStart(2, '0')}:00`,
    itemsQty: 0,
    revenue: 0,
    bills: 0,
    weekendQty: 0,
    weekdayQty: 0,
  }));

  // 2. Drink + Food combos (co-occurrence within a session)
  const pairCounts = new Map();
  const drinkSessionCount = new Map();

  // 3. Menu item velocity for dead stock & weekend prep
  const itemSales = new Map();

  // 4. Offer ROI
  const offerStats = new Map();
  let totalDiscountGiven = 0;
  let totalOfferRevenue = 0;

  // 5. Table turnover
  const tableStats = new Map();

  // 6. Leakage, voids & disputes
  const voidedItemsMap = new Map();
  const disputedItemsMap = new Map();
  let voidedQty = 0;
  let voidedValue = 0;
  let disputedQty = 0;
  let disputedValue = 0;
  let escapedCount = 0;
  let escapedValue = 0;
  const escapedByHour = Array(24).fill(0);
  let totalBillingWaitMinutes = 0;
  let billingWaitSamples = 0;

  // 7. VIP & at-risk regulars
  const customerHistory = new Map();

  for (const s of recentSessions) {
    const isPaid = s.status === 'CLOSED' && PAID.includes(s.paymentMethod);
    const isEscaped = s.status === 'CLOSED' && s.paymentMethod === 'ESCAPED';
    const closedDate = s.closedAt ? new Date(s.closedAt) : new Date(s.createdAt);
    const createdDate = new Date(s.createdAt);

    if (isEscaped) {
      escapedCount += 1;
      escapedValue += s.unpaidTotal ?? 0;
      escapedByHour[indiaHour(closedDate)] += 1;
    }

    if (isPaid) {
      const h = indiaHour(closedDate);
      hours[h].bills += 1;
      hours[h].revenue += s.paidTotal ?? 0;

      if (s.billingGeneratedAt && s.closedAt) {
        const waitMin = (+new Date(s.closedAt) - +new Date(s.billingGeneratedAt)) / 60_000;
        if (waitMin >= 0 && waitMin <= 360) {
          totalBillingWaitMinutes += waitMin;
          billingWaitSamples += 1;
        }
      }

      // Table turnover
      const tbl = s.table || tableById.get(s.tableId);
      if (tbl) {
        const tEntry = tableStats.get(tbl.id) || {
          id: tbl.id,
          name: tbl.name,
          seats: tbl.seats || 4,
          sessions: 0,
          revenue: 0,
          totalMinutes: 0,
        };
        tEntry.sessions += 1;
        tEntry.revenue += s.paidTotal ?? 0;
        const durationMin = Math.max(1, Math.min(720, (+closedDate - +createdDate) / 60_000));
        tEntry.totalMinutes += durationMin;
        tableStats.set(tbl.id, tEntry);
      }

      // Customer history for VIP & At-risk
      const ident = customerIdentity(s);
      if (ident.key) {
        const cEntry = customerHistory.get(ident.key) || {
          ...ident,
          visits: 0,
          totalSpent: 0,
          totalPartySize: 0,
          lastVisitMs: 0,
          favoriteItems: new Map(),
        };
        if (ident.name && cEntry.name.startsWith('Guest')) cEntry.name = ident.name;
        cEntry.visits += 1;
        cEntry.totalSpent += s.paidTotal ?? 0;
        cEntry.totalPartySize += s.booking?.partySize || 1;
        cEntry.lastVisitMs = Math.max(cEntry.lastVisitMs, +closedDate);
        for (const it of s.items || []) {
          if (it.status === 'CONFIRMED') {
            cEntry.favoriteItems.set(it.nameSnapshot, (cEntry.favoriteItems.get(it.nameSnapshot) || 0) + (it.qty || 0));
          }
        }
        customerHistory.set(ident.key, cEntry);
      }
    }

    // Track drinks & food in this paid session for combos
    const sessionDrinks = new Map();
    const sessionFoods = new Map();

    for (const item of s.items || []) {
      const menu = menuById.get(item.menuItemId);
      const category = menu?.category || 'Uncategorized';
      const type = item.typeSnapshot || menu?.type || catTypeByName.get(category.toLowerCase()) || 'BAR';
      const qty = Number(item.qty) || 0;
      const gross = (Number(item.priceSnapshot) || 0) * qty;
      const net = lineAmount(item);
      const discount = Number(item.discountSnapshot) || 0;

      if (item.status === 'VOIDED' || item.status === 'VOID_REQUESTED') {
        voidedQty += qty;
        voidedValue += gross;
        const vEntry = voidedItemsMap.get(item.nameSnapshot) || { name: item.nameSnapshot, category, qty: 0, value: 0 };
        vEntry.qty += qty;
        vEntry.value += gross;
        voidedItemsMap.set(item.nameSnapshot, vEntry);
        continue;
      }

      if (item.status === 'DISPUTED') {
        disputedQty += qty;
        disputedValue += gross;
        const dEntry = disputedItemsMap.get(item.nameSnapshot) || { name: item.nameSnapshot, category, qty: 0, value: 0 };
        dEntry.qty += qty;
        dEntry.value += gross;
        disputedItemsMap.set(item.nameSnapshot, dEntry);
        continue;
      }

      if (item.status !== 'CONFIRMED' || !isPaid) continue;

      const itemTime = new Date(item.createdAt || s.createdAt);
      const h = indiaHour(itemTime);
      const wd = indiaWeekday(itemTime); // 0=Mon..6=Sun
      const isWeekend = wd >= 4; // Fri, Sat, Sun

      hours[h].itemsQty += qty;
      if (isWeekend) hours[h].weekendQty += qty;
      else hours[h].weekdayQty += qty;

      // Item velocity
      const vel = itemSales.get(item.menuItemId) || {
        menuItemId: item.menuItemId,
        name: item.nameSnapshot || menu?.name || 'Item',
        category,
        type,
        size: menu?.size || '',
        qty: 0,
        revenue: 0,
        weekendQty: 0,
      };
      vel.qty += qty;
      vel.revenue += net;
      if (isWeekend) vel.weekendQty += qty;
      itemSales.set(item.menuItemId, vel);

      // Offer ROI
      if (item.offerSnapshot || discount > 0) {
        const offerId = item.offerSnapshot?.id || 'manual-discount';
        const offerName = item.offerSnapshot?.name || 'Applied Offer';
        const kind = item.offerSnapshot?.kind || 'PERCENT';
        totalDiscountGiven += discount;
        totalOfferRevenue += net;

        const oEntry = offerStats.get(offerId) || {
          id: offerId,
          name: offerName,
          kind,
          unitsSold: 0,
          grossRevenue: 0,
          discountGiven: 0,
          netRevenue: 0,
        };
        oEntry.unitsSold += qty;
        oEntry.grossRevenue += gross;
        oEntry.discountGiven += discount;
        oEntry.netRevenue += net;
        offerStats.set(offerId, oEntry);
      }

      if (type === 'BAR' || type === 'BEVERAGES') {
        sessionDrinks.set(item.menuItemId, { id: item.menuItemId, name: item.nameSnapshot, category });
      } else if (type === 'FOOD') {
        sessionFoods.set(item.menuItemId, { id: item.menuItemId, name: item.nameSnapshot, category });
      }
    }

    // Co-occurrence combos
    for (const drink of sessionDrinks.values()) {
      drinkSessionCount.set(drink.id, (drinkSessionCount.get(drink.id) || 0) + 1);
      for (const food of sessionFoods.values()) {
        const key = `${drink.id}__${food.id}`;
        const pEntry = pairCounts.get(key) || {
          drinkId: drink.id,
          drinkName: drink.name,
          foodId: food.id,
          foodName: food.name,
          count: 0,
        };
        pEntry.count += 1;
        pairCounts.set(key, pEntry);
      }
    }
  }

  // Peak Hours & Happy Hour Suggestions
  const activeHours = hours.filter((h) => h.itemsQty > 0 || h.bills > 0);
  const peakHours = [...hours]
    .sort((a, b) => b.itemsQty - a.itemsQty || b.revenue - a.revenue)
    .slice(0, 4)
    .filter((h) => h.itemsQty > 0);

  // Slow evening/afternoon hours (14:00 to 21:00) good for Happy Hour offers
  const slowEveningHours = hours
    .filter((h) => h.hour >= 14 && h.hour <= 21)
    .sort((a, b) => a.itemsQty - b.itemsQty)
    .slice(0, 3)
    .map((h) => h.label);

  // Top Combos
  const combos = [...pairCounts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)
    .map((c) => {
      const base = drinkSessionCount.get(c.drinkId) || 1;
      return {
        ...c,
        confidencePercent: Math.round((c.count / base) * 100),
      };
    });

  // Dead stock / Slow-moving menu & Unavailable top sellers
  const activeMenu = menuItems.filter((m) => m.active);
  const slowMovers = activeMenu
    .map((m) => {
      const sold = itemSales.get(m.id);
      return {
        id: m.id,
        name: m.name,
        category: m.category,
        type: m.type,
        size: m.size,
        price: m.price,
        qtySold: sold?.qty || 0,
        revenue: sold?.revenue || 0,
      };
    })
    .filter((m) => m.qtySold <= 2)
    .sort((a, b) => a.qtySold - b.qtySold || b.price - a.price)
    .slice(0, 20);

  const unavailableTopSellers = menuItems
    .filter((m) => !m.active)
    .map((m) => {
      const sold = itemSales.get(m.id);
      return {
        id: m.id,
        name: m.name,
        category: m.category,
        type: m.type,
        size: m.size,
        qtySold: sold?.qty || 0,
      };
    })
    .filter((m) => m.qtySold > 0)
    .sort((a, b) => b.qtySold - a.qtySold)
    .slice(0, 10);

  const weeksInWindow = Math.max(1, lookbackDays / 7);
  const weekendPrepList = [...itemSales.values()]
    .sort((a, b) => b.weekendQty - a.weekendQty || b.qty - a.qty)
    .slice(0, 15)
    .map((x) => ({
      ...x,
      predictedWeekendQty: Math.max(1, Math.ceil(x.weekendQty / weeksInWindow)),
      predictedWeeklyQty: Math.max(1, Math.ceil(x.qty / weeksInWindow)),
    }));

  // Offer ROI list (merge with configured offers to show unused offers too)
  const offerRoi = offers.map((o) => {
    const stat = offerStats.get(o.id);
    return {
      id: o.id,
      name: o.name,
      kind: o.kind,
      active: o.active,
      unitsSold: stat?.unitsSold || 0,
      grossRevenue: stat?.grossRevenue || 0,
      discountGiven: stat?.discountGiven || 0,
      netRevenue: stat?.netRevenue || 0,
      roiMultiple: stat?.discountGiven ? round1(stat.netRevenue / stat.discountGiven) : null,
    };
  }).sort((a, b) => b.netRevenue - a.netRevenue);

  // Table turnover
  const tableTurnover = [...tableStats.values()]
    .map((t) => ({
      ...t,
      avgDurationMinutes: Math.round(t.totalMinutes / t.sessions),
      avgBill: Math.round(t.revenue / t.sessions),
      revenuePerSeat: Math.round(t.revenue / Math.max(1, t.seats)),
    }))
    .sort((a, b) => b.revenue - a.revenue);

  // Leakage & Voids
  const topVoidedItems = [...voidedItemsMap.values()].sort((a, b) => b.qty - a.qty).slice(0, 8);
  const topDisputedItems = [...disputedItemsMap.values()].sort((a, b) => b.qty - a.qty).slice(0, 8);
  const peakEscapeHourIdx = escapedByHour.reduce((best, cur, idx, arr) => (cur > arr[best] ? idx : best), 0);

  // VIP & At-risk regulars
  const thirtyDaysAgoMs = +now - 30 * DAY;
  const allCustomers = [...customerHistory.values()].map((c) => {
    const daysSinceLastVisit = Math.max(0, Math.round((+now - c.lastVisitMs) / DAY));
    const favs = [...c.favoriteItems.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name]) => name);
    return {
      key: c.key,
      name: c.name,
      phone: c.phone,
      identified: c.identified,
      visits: c.visits,
      totalSpent: c.totalSpent,
      avgPartySize: round1(c.totalPartySize / c.visits),
      daysSinceLastVisit,
      lastVisitDate: indiaDate(new Date(c.lastVisitMs)),
      favoriteItems: favs,
      lastVisitMs: c.lastVisitMs,
    };
  });

  const atRiskRegulars = allCustomers
    .filter((c) => c.visits >= 2 && c.lastVisitMs < thirtyDaysAgoMs)
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 15);

  const vipGroupHosts = allCustomers
    .filter((c) => c.avgPartySize >= 3 || c.totalSpent >= 300000)
    .sort((a, b) => b.totalSpent - a.totalSpent || b.avgPartySize - a.avgPartySize)
    .slice(0, 15);

  return {
    lookbackDays,
    hourlyDemand: {
      hours,
      activeHoursCount: activeHours.length,
      peakHours,
      suggestedHappyHours: slowEveningHours,
    },
    combos,
    menuHealth: {
      slowMovers,
      unavailableTopSellers,
      weekendPrepList,
    },
    offerRoi: {
      totalDiscountGiven,
      totalOfferRevenue,
      offers: offerRoi,
    },
    tableTurnover,
    leakage: {
      voidedQty,
      voidedValue,
      disputedQty,
      disputedValue,
      escapedCount,
      escapedValue,
      peakEscapeHour: escapedCount > 0 ? `${String(peakEscapeHourIdx).padStart(2, '0')}:00` : null,
      avgBillingWaitMinutes: billingWaitSamples > 0 ? Math.round(totalBillingWaitMinutes / billingWaitSamples) : null,
      topVoidedItems,
      topDisputedItems,
    },
    retention: {
      atRiskRegulars,
      vipGroupHosts,
    },
  };
}

export async function buildBusinessInsights(query = {}, now = new Date()) {
  const lookbackDays = Math.min(365, Math.max(7, Number(query.days) || 90));
  const since = new Date(+now - lookbackDays * DAY);

  const [sessions, menuItems, menuCategories, offers, tables] = await Promise.all([
    prisma.session.findMany({
      where: {
        OR: [
          { closedAt: { gte: since, lte: now } },
          { createdAt: { gte: since, lte: now } },
        ],
      },
      select: {
        id: true,
        tableId: true,
        status: true,
        paymentMethod: true,
        paidTotal: true,
        unpaidTotal: true,
        ownerDeviceId: true,
        createdAt: true,
        closedAt: true,
        billingGeneratedAt: true,
        table: { select: { id: true, name: true, seats: true } },
        booking: {
          select: {
            customerName: true,
            customerPhone: true,
            partySize: true,
          },
        },
        members: { select: { name: true, isOwner: true } },
        items: {
          select: {
            menuItemId: true,
            nameSnapshot: true,
            priceSnapshot: true,
            discountSnapshot: true,
            offerSnapshot: true,
            qty: true,
            typeSnapshot: true,
            status: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.menuItem.findMany({
      select: { id: true, name: true, category: true, size: true, type: true, price: true, active: true },
    }),
    prisma.menuCategory.findMany({
      select: { name: true, type: true },
    }),
    prisma.offer.findMany({
      select: { id: true, name: true, kind: true, active: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.table.findMany({
      select: { id: true, name: true, seats: true },
    }),
  ]);

  return computeBusinessInsights({
    sessions,
    menuItems,
    menuCategories,
    offers,
    tables,
    lookbackDays,
    now,
  });
}
