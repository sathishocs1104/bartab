import { prisma } from '../db.js';
import { lineAmount } from './offerService.js';
import { computeDailyPlan } from './dailyPlanService.js';

const DAY = 86_400_000;
const OFFSET = 330 * 60_000; // Asia/Kolkata (+05:30)
const PAID = ['CASH', 'UPI', 'CARD'];

export const WEEKDAYS = [
  { index: 0, short: 'Mon', name: 'Monday' },
  { index: 1, short: 'Tue', name: 'Tuesday' },
  { index: 2, short: 'Wed', name: 'Wednesday' },
  { index: 3, short: 'Thu', name: 'Thursday' },
  { index: 4, short: 'Fri', name: 'Friday' },
  { index: 5, short: 'Sat', name: 'Saturday' },
  { index: 6, short: 'Sun', name: 'Sunday' },
];

// Major Indian & bar-relevant festivals (2025–2027) with category surge multipliers.
export const FESTIVAL_CALENDAR = [
  {
    id: 'pongal',
    name: 'Pongal / Makar Sankranti',
    dates: ['2025-01-14', '2026-01-14', '2027-01-15'],
    windowDays: 3,
    focus: 'Beer, Brandy/Whiskey & Non-Veg/Veg Festive Platters',
    multipliers: { BAR: 1.45, FOOD: 1.4, BEVERAGES: 1.35, TOBACCO: 1.25 },
  },
  {
    id: 'republic_day',
    name: 'Republic Day Weekend',
    dates: ['2025-01-26', '2026-01-26', '2027-01-26'],
    windowDays: 2,
    focus: 'Draft & Bottled Beer, Cocktails & Bar Starters',
    multipliers: { BAR: 1.3, FOOD: 1.25, BEVERAGES: 1.25, TOBACCO: 1.15 },
  },
  {
    id: 'valentines',
    name: "Valentine's Day",
    dates: ['2025-02-14', '2026-02-14', '2027-02-14'],
    windowDays: 2,
    focus: 'Wine, Vodka, Gin, Cocktails, Mocktails & Desserts',
    multipliers: { BAR: 1.4, FOOD: 1.35, BEVERAGES: 1.4, TOBACCO: 1.1 },
  },
  {
    id: 'holi',
    name: 'Holi',
    dates: ['2025-03-14', '2026-03-04', '2027-03-22'],
    windowDays: 2,
    focus: 'Chilled Beer, Vodka, Gin, Breezers & Chaat/Starters',
    multipliers: { BAR: 1.5, FOOD: 1.3, BEVERAGES: 1.45, TOBACCO: 1.25 },
  },
  {
    id: 'tamil_new_year',
    name: 'Tamil New Year / Vishu',
    dates: ['2025-04-14', '2026-04-14', '2027-04-14'],
    windowDays: 2,
    focus: 'Beer, Whiskey, Family Veg & Chicken Specials',
    multipliers: { BAR: 1.35, FOOD: 1.35, BEVERAGES: 1.3, TOBACCO: 1.15 },
  },
  {
    id: 'independence_day',
    name: 'Independence Day Weekend',
    dates: ['2025-08-15', '2026-08-15', '2027-08-15'],
    windowDays: 2,
    focus: 'Beer, Whiskey & Group Appetizer Platters',
    multipliers: { BAR: 1.3, FOOD: 1.25, BEVERAGES: 1.2, TOBACCO: 1.15 },
  },
  {
    id: 'onam',
    name: 'Onam',
    dates: ['2025-09-05', '2026-08-26', '2027-09-15'],
    windowDays: 2,
    focus: 'Rum, Brandy, Beer & South Indian Starters',
    multipliers: { BAR: 1.35, FOOD: 1.35, BEVERAGES: 1.25, TOBACCO: 1.15 },
  },
  {
    id: 'ganesh_chaturthi',
    name: 'Ganesh Chaturthi',
    dates: ['2025-08-27', '2026-09-14', '2027-09-04'],
    windowDays: 2,
    focus: 'Veg Appetizers, Mocktails & Weekend Beer/Spirits',
    multipliers: { BAR: 1.25, FOOD: 1.35, BEVERAGES: 1.35, TOBACCO: 1.15 },
  },
  {
    id: 'dussehra',
    name: 'Ayudha Pooja / Dussehra',
    dates: ['2025-10-02', '2026-10-20', '2027-10-10'],
    windowDays: 3,
    focus: 'Whiskey, Beer, Chicken & Veg Starters',
    multipliers: { BAR: 1.45, FOOD: 1.4, BEVERAGES: 1.3, TOBACCO: 1.2 },
  },
  {
    id: 'diwali',
    name: 'Diwali',
    dates: ['2025-10-20', '2026-11-08', '2027-10-29'],
    windowDays: 4,
    focus: 'Premium Whiskey, Vodka, Imported Beer, Chicken & Veg Platters',
    multipliers: { BAR: 1.65, FOOD: 1.5, BEVERAGES: 1.45, TOBACCO: 1.35 },
  },
  {
    id: 'christmas',
    name: 'Christmas Eve & Christmas',
    dates: ['2025-12-25', '2026-12-25', '2027-12-25'],
    windowDays: 3,
    focus: 'Wine, Rum, Whiskey, Beer & Roast/Grill Starters',
    multipliers: { BAR: 1.6, FOOD: 1.5, BEVERAGES: 1.4, TOBACCO: 1.3 },
  },
  {
    id: 'new_year',
    name: "New Year's Eve",
    dates: ['2025-12-31', '2026-12-31', '2027-12-31'],
    windowDays: 3,
    focus: 'Beer, Vodka, Whiskey, Shots, Mixers & Finger Food',
    multipliers: { BAR: 1.85, FOOD: 1.6, BEVERAGES: 1.65, TOBACCO: 1.45 },
  },
];

export const indiaDate = (date) => new Date(+date + OFFSET).toISOString().slice(0, 10);

// Returns 0 = Mon .. 6 = Sun in Asia/Kolkata.
export function indiaWeekday(date) {
  const utcDay = new Date(+date + OFFSET).getUTCDay();
  return (utcDay + 6) % 7;
}

export function classifyFoodSegment(name = '', category = '') {
  const text = `${name} ${category}`.toLowerCase();
  if (/\b(chicken|murgh|tangdi|wings|drumstick|lolli?pop|65)\b/.test(text)) return 'Chicken';
  if (/\b(prawn|prawns|shrimp|fish|crab|squid|calamari|pomfret|surmai|seafood|lobster|tôm|tom)\b/.test(text)) return 'Seafood';
  if (/\b(mutton|lamb|keema|gosht|kothukari|pork|bacon|pepperoni|beef|ham)\b/.test(text)) return 'Mutton / Meat';
  if (/\b(egg|omelette|bhurji|anda)\b/.test(text)) return 'Egg';
  if (/\b(veg|vegetarian|paneer|gobi|aloo|mushroom|dal|corn|cheese|margherita|salad|tofu|broccoli|babycorn|palak|chana|rajma|masala papad|peanut|fries|nachos)\b/.test(text) && !/\bnon[-\s]?veg\b/.test(text)) {
    return 'Veg';
  }
  if (/\bnon[-\s]?veg\b/.test(text)) return 'Non-Veg (Other)';
  return 'Veg / Other';
}

export function classifyDrinkFamily(name = '', category = '') {
  const text = `${category} ${name}`.toLowerCase();
  if (/\b(beer|lager|ale|stout|ipa|draught|draft|kingfisher|heineken|corona|budweiser|bira|hoegaarden|carlsberg|tuborg|amstel|simba)\b/.test(text)) return 'Beer';
  if (/\b(whiskey|whisky|scotch|bourbon|single malt|jameson|jack daniel|johnnie|chivas|glenfiddich|glenlivet|blenders|royal stag|antiquity|100 pipers|black dog|teachers|ballantine|jim beam|monkey shoulder)\b/.test(text)) return 'Whiskey';
  if (/\b(vodka|absolut|smirnoff|grey goose|ketel|ciroc|magic moments|belvedere)\b/.test(text)) return 'Vodka';
  if (/\b(rum|bacardi|old monk|captain morgan|havana|malibu)\b/.test(text)) return 'Rum';
  if (/\b(gin|bombay|tanqueray|hendrick|beefeater|gordons|greater than|hapusa|stranger)\b/.test(text)) return 'Gin';
  if (/\b(tequila|mezcal|jose cuervo|patron|don julio|camino)\b/.test(text)) return 'Tequila';
  if (/\b(wine|shiraz|cabernet|merlot|chardonnay|sauvignon|prosecco|champagne|sula|fratelli|ros[eé])\b/.test(text)) return 'Wine';
  if (/\b(cocktail|mojito|margarita|negroni|martini|cosmopolitan|spritz|sangria|long island|old fashioned|sour|shooter|shot)\b/.test(text)) return 'Cocktails & Shots';
  if (/\b(brandy|cognac|hennessy|mansion house|morpheus)\b/.test(text)) return 'Brandy';
  return category || 'Other Spirits';
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function nextDateForWeekday(targetDayIndex, now) {
  const todayIdx = indiaWeekday(now);
  const diff = (targetDayIndex - todayIdx + 7) % 7;
  return indiaDate(new Date(+now + diff * DAY));
}

function countCalendarWeekdays(startDate, endDate) {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  const startStr = indiaDate(startDate);
  const endStr = indiaDate(endDate);
  let cursor = new Date(`${startStr}T00:00:00+05:30`);
  const endMs = +new Date(`${endStr}T00:00:00+05:30`);
  while (+cursor <= endMs) {
    counts[indiaWeekday(cursor)] += 1;
    cursor = new Date(+cursor + DAY);
  }
  return counts;
}

function topSorted(map, limit, totalRef = 0) {
  return [...map.values()]
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, limit)
    .map((entry) => ({
      ...entry,
      sharePercent: totalRef > 0 ? Math.round((entry.qty / totalRef) * 100) : 0,
    }));
}

export function analyzeSalesHistory({
  items = [],
  sessions = [],
  menuItems = [],
  menuCategories = [],
  lookbackDays = 90,
  now = new Date(),
}) {
  const menuById = new Map(menuItems.map((m) => [m.id, m]));
  const catTypeByName = new Map(menuCategories.map((c) => [c.name.toLowerCase(), c.type]));

  const cutoffMs = +now - lookbackDays * DAY;
  const recentCutoffMs = +now - 28 * DAY; // Last 4 weeks get higher weight in trend forecast

  const validItems = items.filter((item) => {
    if (item.status !== 'CONFIRMED') return false;
    const ts = +new Date(item.createdAt);
    return Number.isFinite(ts) && ts >= cutoffMs && ts <= +now;
  });

  const validSessions = sessions.filter((s) => {
    const ts = +new Date(s.closedAt || s.createdAt);
    return Number.isFinite(ts) && ts >= cutoffMs && ts <= +now;
  });

  // Determine actual date span in the data so averages aren't diluted if bar opened recently
  const allTimestamps = validItems.map((i) => +new Date(i.createdAt));
  const earliestDataMs = allTimestamps.length ? Math.min(...allTimestamps) : cutoffMs;
  const effectiveStartMs = Math.max(cutoffMs, earliestDataMs);
  const calendarWeekdayCounts = countCalendarWeekdays(new Date(effectiveStartMs), now);
  const dataSpanDays = Math.max(1, Math.round((+now - effectiveStartMs) / DAY) + 1);

  const activeDatesPerWeekday = Array.from({ length: 7 }, () => new Set());
  const billsPerWeekday = Array(7).fill(0);

  for (const s of validSessions) {
    const ts = new Date(s.closedAt || s.createdAt);
    const wd = indiaWeekday(ts);
    billsPerWeekday[wd] += 1;
    activeDatesPerWeekday[wd].add(indiaDate(ts));
  }

  // Per-weekday aggregators
  const wdStats = WEEKDAYS.map((w) => ({
    ...w,
    totalRevenue: 0,
    totalQty: 0,
    recentRevenue: 0,
    recentQty: 0,
    barCategories: new Map(),
    drinkFamilies: new Map(),
    barItems: new Map(),
    foodCategories: new Map(),
    foodSegments: new Map(),
    foodItems: new Map(),
  }));

  // Overall aggregators for Mon-Sun matrices
  const barCategoryMatrix = new Map();
  const drinkFamilyMatrix = new Map();
  const barItemMatrix = new Map();
  const foodCategoryMatrix = new Map();
  const foodSegmentMatrix = new Map();
  const foodItemMatrix = new Map();

  // Date-keyed sales for historical festival lookup
  const salesByDate = new Map();

  let totalRevenue = 0;
  let totalQty = 0;

  for (const item of validItems) {
    const createdAt = new Date(item.createdAt);
    const wd = indiaWeekday(createdAt);
    const dateStr = indiaDate(createdAt);
    const isRecent = +createdAt >= recentCutoffMs;
    const menu = menuById.get(item.menuItemId);

    const category = menu?.category || 'Uncategorized';
    const type = item.typeSnapshot || menu?.type || catTypeByName.get(category.toLowerCase()) || 'BAR';
    const name = item.nameSnapshot || menu?.name || 'Unknown item';
    const size = menu?.size || '';
    const origin = menu?.origin || 'NOT_APPLICABLE';
    const qty = Number(item.qty) || 0;
    const revenue = lineAmount(item);

    totalRevenue += revenue;
    totalQty += qty;
    activeDatesPerWeekday[wd].add(dateStr);

    const dayBucket = wdStats[wd];
    dayBucket.totalRevenue += revenue;
    dayBucket.totalQty += qty;
    if (isRecent) {
      dayBucket.recentRevenue += revenue;
      dayBucket.recentQty += qty;
    }

    if (!salesByDate.has(dateStr)) salesByDate.set(dateStr, []);
    salesByDate.get(dateStr).push({ menuItemId: item.menuItemId, name, size, category, type, qty, revenue });

    const addToMap = (map, key, base) => {
      let entry = map.get(key);
      if (!entry) {
        entry = { ...base, qty: 0, revenue: 0 };
        map.set(key, entry);
      }
      entry.qty += qty;
      entry.revenue += revenue;
    };

    const addToMatrix = (map, key, base) => {
      let entry = map.get(key);
      if (!entry) {
        entry = {
          ...base,
          totalQty: 0,
          totalRevenue: 0,
          byDayQty: Array(7).fill(0),
          byDayRev: Array(7).fill(0),
          recentByDayQty: Array(7).fill(0),
        };
        map.set(key, entry);
      }
      entry.totalQty += qty;
      entry.totalRevenue += revenue;
      entry.byDayQty[wd] += qty;
      entry.byDayRev[wd] += revenue;
      if (isRecent) entry.recentByDayQty[wd] += qty;
    };

    if (type === 'BAR' || type === 'BEVERAGES') {
      const family = type === 'BEVERAGES' ? 'Soft & Mocktails' : classifyDrinkFamily(name, category);
      addToMap(dayBucket.barCategories, category, { category, type });
      addToMap(dayBucket.drinkFamilies, family, { family });
      addToMap(dayBucket.barItems, item.menuItemId, { menuItemId: item.menuItemId, name, size, category, origin, family });

      addToMatrix(barCategoryMatrix, category, { category, type });
      addToMatrix(drinkFamilyMatrix, family, { family });
      addToMatrix(barItemMatrix, item.menuItemId, { menuItemId: item.menuItemId, name, size, category, origin, family });
    } else if (type === 'FOOD') {
      const segment = classifyFoodSegment(name, category);
      addToMap(dayBucket.foodCategories, category, { category });
      addToMap(dayBucket.foodSegments, segment, { segment });
      addToMap(dayBucket.foodItems, item.menuItemId, { menuItemId: item.menuItemId, name, size, category, segment });

      addToMatrix(foodCategoryMatrix, category, { category });
      addToMatrix(foodSegmentMatrix, segment, { segment });
      addToMatrix(foodItemMatrix, item.menuItemId, { menuItemId: item.menuItemId, name, size, category, segment });
    }
  }

  // Denominator per weekday: use calendar weekdays in the active data span (min 1)
  const dayDivisors = calendarWeekdayCounts.map((c, idx) => Math.max(1, c, activeDatesPerWeekday[idx].size));
  const recentWeeks = Math.max(1, Math.min(4, Math.ceil(dataSpanDays / 7)));

  const totalAvgDailyRev = wdStats.reduce((sum, d, idx) => sum + d.totalRevenue / dayDivisors[idx], 0) / 7;

  const weekdays = wdStats.map((d, idx) => {
    const div = dayDivisors[idx];
    const avgRevenue = Math.round(d.totalRevenue / div);
    const avgQty = round1(d.totalQty / div);
    const avgBills = round1(billsPerWeekday[idx] / div);

    // Weighted forecast: 60% overall weekday average + 40% recent 4-week weekday average
    const recentAvgRev = d.recentRevenue / recentWeeks;
    const recentAvgQty = d.recentQty / recentWeeks;
    const predictedRevenue = d.recentRevenue > 0 ? Math.round(avgRevenue * 0.6 + recentAvgRev * 0.4) : avgRevenue;
    const predictedQty = d.recentQty > 0 ? round1(avgQty * 0.6 + recentAvgQty * 0.4) : avgQty;

    const demandIndex = totalAvgDailyRev > 0 ? round1(avgRevenue / totalAvgDailyRev) : 1;
    const demandLevel = demandIndex >= 1.2 ? 'HIGH' : demandIndex <= 0.8 ? 'LOW' : 'MEDIUM';

    const barTotalDayQty = [...d.barCategories.values()].reduce((s, x) => s + x.qty, 0);
    const foodTotalDayQty = [...d.foodCategories.values()].reduce((s, x) => s + x.qty, 0);

    const mapDayBreakdown = (map, totalRef, limit) =>
      topSorted(map, limit, totalRef).map((x) => ({
        ...x,
        avgQty: round1(x.qty / div),
        avgRevenue: Math.round(x.revenue / div),
        predictedQty: round1(x.qty / div),
      }));

    return {
      index: d.index,
      short: d.short,
      name: d.name,
      observedDays: activeDatesPerWeekday[idx].size,
      calendarDays: div,
      avgRevenue,
      avgQty,
      avgBills,
      predictedNextDate: nextDateForWeekday(idx, now),
      predictedRevenue,
      predictedQty,
      demandIndex,
      demandLevel,
      barCategories: mapDayBreakdown(d.barCategories, barTotalDayQty, 8),
      drinkFamilies: mapDayBreakdown(d.drinkFamilies, barTotalDayQty, 8),
      topBarItems: mapDayBreakdown(d.barItems, barTotalDayQty, 8),
      foodCategories: mapDayBreakdown(d.foodCategories, foodTotalDayQty, 8),
      foodSegments: mapDayBreakdown(d.foodSegments, foodTotalDayQty, 6),
      topFoodItems: mapDayBreakdown(d.foodItems, foodTotalDayQty, 8),
    };
  });

  const formatMatrixRows = (matrixMap, limit = 20) =>
    [...matrixMap.values()]
      .sort((a, b) => b.totalQty - a.totalQty || b.totalRevenue - a.totalRevenue)
      .slice(0, limit)
      .map((entry) => {
        const days = entry.byDayQty.map((q, idx) => {
          const avgQty = round1(q / dayDivisors[idx]);
          const avgRevenue = Math.round(entry.byDayRev[idx] / dayDivisors[idx]);
          const recentAvg = entry.recentByDayQty[idx] / recentWeeks;
          const predictedQty = entry.recentByDayQty[idx] > 0 ? round1(avgQty * 0.6 + recentAvg * 0.4) : avgQty;
          return {
            dayIndex: idx,
            short: WEEKDAYS[idx].short,
            avgQty,
            avgRevenue,
            predictedQty,
          };
        });
        const peak = days.reduce((best, cur) => (cur.avgQty > best.avgQty ? cur : best), days[0]);
        const predictedNext7DaysQty = round1(days.reduce((s, x) => s + x.predictedQty, 0));
        return {
          ...entry,
          byDayQty: undefined,
          byDayRev: undefined,
          recentByDayQty: undefined,
          peakDay: peak.avgQty > 0 ? peak.name || WEEKDAYS[peak.dayIndex].name : '—',
          peakDayShort: peak.avgQty > 0 ? peak.short : '—',
          predictedNext7DaysQty,
          days,
        };
      });

  const barCategoriesMatrix = formatMatrixRows(barCategoryMatrix, 15);
  const drinkFamiliesMatrix = formatMatrixRows(drinkFamilyMatrix, 12);
  const topBarBrands = formatMatrixRows(barItemMatrix, 15);

  const foodTotalAll = [...foodSegmentMatrix.values()].reduce((s, x) => s + x.totalQty, 0);
  const foodSegments = formatMatrixRows(foodSegmentMatrix, 10).map((s) => ({
    ...s,
    sharePercent: foodTotalAll > 0 ? Math.round((s.totalQty / foodTotalAll) * 100) : 0,
  }));
  const foodCategories = formatMatrixRows(foodCategoryMatrix, 12);
  const topFoodItems = formatMatrixRows(foodItemMatrix, 15);

  // Peak-day baseline per item for festival stocking projections
  const peakDayFactor = Math.max(...weekdays.map((w) => w.demandIndex), 1.2);
  const festivalBaselineBar = topBarBrands.slice(0, 10).map((item) => {
    const peakAvg = Math.max(...item.days.map((d) => d.avgQty), 0.5);
    return { ...item, peakAvg };
  });
  const festivalBaselineFood = topFoodItems.slice(0, 8).map((item) => {
    const peakAvg = Math.max(...item.days.map((d) => d.avgQty), 0.5);
    return { ...item, peakAvg };
  });

  const todayStr = indiaDate(now);
  const festivals = FESTIVAL_CALENDAR.map((fest) => {
    // Find next occurrence on or after today (or latest date if all passed)
    const upcomingDate = fest.dates.find((d) => d >= todayStr) || fest.dates[fest.dates.length - 1];
    const daysUntil = Math.round((+new Date(`${upcomingDate}T00:00:00+05:30`) - +new Date(`${todayStr}T00:00:00+05:30`)) / DAY);

    // Check if any past occurrence has sales in the 3-day window around the festival
    const pastDates = fest.dates.filter((d) => d < todayStr);
    const historicalItems = new Map();
    let historicalDaysFound = 0;

    for (const pDate of pastDates) {
      const baseMs = +new Date(`${pDate}T00:00:00+05:30`);
      for (let offset = -1; offset <= 1; offset++) {
        const checkStr = indiaDate(new Date(baseMs + offset * DAY));
        const daySales = salesByDate.get(checkStr);
        if (daySales?.length) {
          historicalDaysFound += 1;
          for (const row of daySales) {
            const cur = historicalItems.get(row.menuItemId) || { ...row, qty: 0, revenue: 0 };
            cur.qty += row.qty;
            cur.revenue += row.revenue;
            historicalItems.set(row.menuItemId, cur);
          }
        }
      }
    }

    const hasHistorical = historicalDaysFound > 0 && historicalItems.size > 0;
    const surgePercent = Math.round(((fest.multipliers.BAR - 1) * 100));

    let barStockRecommendations = [];
    let foodStockRecommendations = [];

    if (hasHistorical) {
      const allHist = [...historicalItems.values()];
      barStockRecommendations = allHist
        .filter((x) => x.type === 'BAR' || x.type === 'BEVERAGES')
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 8)
        .map((x) => ({
          menuItemId: x.menuItemId,
          name: x.name,
          size: x.size,
          category: x.category,
          normalDailyQty: round1(x.qty / historicalDaysFound),
          recommendedWindowQty: Math.ceil((x.qty / historicalDaysFound) * fest.windowDays * 1.15),
          upliftPercent: surgePercent,
        }));
      foodStockRecommendations = allHist
        .filter((x) => x.type === 'FOOD')
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 6)
        .map((x) => ({
          menuItemId: x.menuItemId,
          name: x.name,
          size: x.size,
          category: x.category,
          segment: classifyFoodSegment(x.name, x.category),
          normalDailyQty: round1(x.qty / historicalDaysFound),
          recommendedWindowQty: Math.ceil((x.qty / historicalDaysFound) * fest.windowDays * 1.15),
          upliftPercent: Math.round((fest.multipliers.FOOD - 1) * 100),
        }));
    } else {
      barStockRecommendations = festivalBaselineBar.map((x) => ({
        menuItemId: x.menuItemId,
        name: x.name,
        size: x.size,
        category: x.category,
        normalDailyQty: round1(x.totalQty / dataSpanDays),
        recommendedWindowQty: Math.max(2, Math.ceil(x.peakAvg * fest.multipliers.BAR * fest.windowDays)),
        upliftPercent: surgePercent,
      }));
      foodStockRecommendations = festivalBaselineFood.map((x) => ({
        menuItemId: x.menuItemId,
        name: x.name,
        size: x.size,
        category: x.category,
        segment: x.segment,
        normalDailyQty: round1(x.totalQty / dataSpanDays),
        recommendedWindowQty: Math.max(2, Math.ceil(x.peakAvg * fest.multipliers.FOOD * fest.windowDays)),
        upliftPercent: Math.round((fest.multipliers.FOOD - 1) * 100),
      }));
    }

    return {
      id: fest.id,
      name: fest.name,
      date: upcomingDate,
      daysUntil,
      windowDays: fest.windowDays,
      focus: fest.focus,
      source: hasHistorical ? 'HISTORICAL' : 'PROJECTED',
      expectedSurgePercent: surgePercent,
      foodSurgePercent: Math.round((fest.multipliers.FOOD - 1) * 100),
      barStockRecommendations,
      foodStockRecommendations,
    };
  }).sort((a, b) => {
    const aUpcoming = a.daysUntil >= 0 ? a.daysUntil : 9999 + Math.abs(a.daysUntil);
    const bUpcoming = b.daysUntil >= 0 ? b.daysUntil : 9999 + Math.abs(b.daysUntil);
    return aUpcoming - bUpcoming;
  });

  // Actionable summary highlights
  const highlights = [];
  if (validItems.length > 0) {
    const peakDay = weekdays.reduce((best, d) => (d.avgRevenue > best.avgRevenue ? d : best), weekdays[0]);
    highlights.push({
      kind: 'PEAK_DAY',
      title: `${peakDay.name} is your busiest day`,
      detail: `Averages ${peakDay.avgQty} items/day (${Math.round((peakDay.demandIndex - 1) * 100)}% vs weekly average).`,
    });

    if (drinkFamiliesMatrix.length > 0) {
      const topDrink = drinkFamiliesMatrix[0];
      highlights.push({
        kind: 'TOP_BAR',
        title: `${topDrink.family} leads Bar sales`,
        detail: `${topDrink.totalQty} units sold · Peak day: ${topDrink.peakDay}.`,
      });
    }

    if (foodSegments.length > 0) {
      const topFood = foodSegments[0];
      const secondFood = foodSegments[1];
      highlights.push({
        kind: 'FOOD_SPLIT',
        title: `${topFood.segment} leads Food (${topFood.sharePercent}%)`,
        detail: secondFood
          ? `${topFood.segment} (${topFood.totalQty} orders) vs ${secondFood.segment} (${secondFood.totalQty} orders) · Peak: ${topFood.peakDay}.`
          : `${topFood.totalQty} orders · Peak day: ${topFood.peakDay}.`,
      });
    }

    const nextFest = festivals.find((f) => f.daysUntil >= 0) || festivals[0];
    if (nextFest) {
      highlights.push({
        kind: 'FESTIVAL',
        title: `Next festival: ${nextFest.name} (${nextFest.daysUntil >= 0 ? `in ${nextFest.daysUntil} days` : nextFest.date.split('-').reverse().join('/')})`,
        detail: `Expected +${nextFest.expectedSurgePercent}% bar surge · Focus: ${nextFest.focus}.`,
      });
    }
  }

  return {
    meta: {
      lookbackDays,
      dataSpanDays,
      totalConfirmedItems: validItems.length,
      totalQty,
      totalRevenue,
      hasEnoughData: validItems.length > 0,
      todayWeekday: indiaWeekday(now),
      tomorrowWeekday: (indiaWeekday(now) + 1) % 7,
      peakDayFactor,
    },
    highlights,
    weekdays,
    barMatrix: {
      drinkFamilies: drinkFamiliesMatrix,
      categories: barCategoriesMatrix,
      topBrands: topBarBrands,
    },
    foodInsights: {
      segments: foodSegments,
      categories: foodCategories,
      topItems: topFoodItems,
    },
    festivals,
  };
}

export function computeMonthlyCustomerAndWaiterStats({
  sessions = [],
  staff = [],
  month,
  now = new Date(),
}) {
  const targetMonth = /^\d{4}-\d{2}$/.test(month || '') ? month : indiaDate(now).slice(0, 7);
  const monthStart = new Date(`${targetMonth}-01T00:00:00+05:30`);
  const nextMonthDate = new Date(monthStart);
  nextMonthDate.setUTCMonth(nextMonthDate.getUTCMonth() + 1);

  const monthPaidSessions = sessions.filter((s) => {
    if (s.status !== 'CLOSED' || !PAID.includes(s.paymentMethod)) return false;
    const ts = new Date(s.closedAt || s.createdAt);
    return +ts >= +monthStart && +ts < +nextMonthDate;
  });

  const customerMap = new Map();
  let totalMonthlyRevenue = 0;

  for (const s of monthPaidSessions) {
    const paid = s.paidTotal ?? 0;
    totalMonthlyRevenue += paid;
    const phone = s.booking?.customerPhone?.trim() || '';
    const name = s.booking?.customerName?.trim() || s.members?.find((m) => m.isOwner)?.name?.trim() || '';
    const device = s.ownerDeviceId && s.ownerDeviceId !== 'staff-pos' ? s.ownerDeviceId : '';

    const normalizedPhone = phone.replace(/\s+/g, '');
    const key = normalizedPhone
      ? `phone:${normalizedPhone}`
      : name
        ? `name:${name.toLowerCase()}`
        : device
          ? `device:${device}`
          : `session:${s.id}`;

    let entry = customerMap.get(key);
    if (!entry) {
      entry = {
        key,
        name: name || (normalizedPhone ? `Guest (${normalizedPhone.slice(-4)})` : 'Walk-in Guest'),
        phone: normalizedPhone || null,
        identified: Boolean(normalizedPhone || name),
        visits: 0,
        totalSpent: 0,
        lastVisit: s.closedAt || s.createdAt,
        itemCounts: new Map(),
      };
      customerMap.set(key, entry);
    }
    if (name && entry.name.startsWith('Guest')) entry.name = name;
    entry.visits += 1;
    entry.totalSpent += paid;
    const visitTime = new Date(s.closedAt || s.createdAt);
    if (+visitTime > +new Date(entry.lastVisit)) entry.lastVisit = s.closedAt || s.createdAt;

    for (const item of s.items || []) {
      if (item.status !== 'CONFIRMED') continue;
      const iName = item.nameSnapshot || 'Item';
      entry.itemCounts.set(iName, (entry.itemCounts.get(iName) || 0) + (Number(item.qty) || 0));
    }
  }

  const allCustomers = [...customerMap.values()].map((c) => {
    const topItems = [...c.itemCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([itemName, qty]) => ({ name: itemName, qty }));
    return {
      key: c.key,
      name: c.name,
      phone: c.phone,
      identified: c.identified,
      visits: c.visits,
      totalSpent: c.totalSpent,
      avgSpent: c.visits > 0 ? Math.round(c.totalSpent / c.visits) : 0,
      lastVisit: c.lastVisit,
      topItems,
    };
  });

  const repeatedCustomers = allCustomers
    .filter((c) => c.visits >= 2)
    .sort((a, b) => b.totalSpent - a.totalSpent || b.visits - a.visits)
    .slice(0, 25);

  const maxVisitCustomers = [...allCustomers]
    .sort((a, b) => b.visits - a.visits || b.totalSpent - a.totalSpent)
    .slice(0, 15);

  const repeatRevenueTotal = allCustomers
    .filter((c) => c.visits >= 2)
    .reduce((sum, c) => sum + c.totalSpent, 0);
  const repeatVisitsTotal = allCustomers
    .filter((c) => c.visits >= 2)
    .reduce((sum, c) => sum + c.visits, 0);

  // Waiter customer attendance in the target month (includes all non-cancelled sessions in month)
  const monthAllSessions = sessions.filter((s) => {
    const ts = new Date(s.createdAt);
    return +ts >= +monthStart && +ts < +nextMonthDate;
  });

  const waiterStats = staff
    .filter((w) => w.role === 'WAITER')
    .map((w) => {
      let customersAttended = 0;
      let tablesSeated = 0;
      let sessionsServed = 0;
      let revenueGenerated = 0;

      for (const s of monthAllSessions) {
        const seatedByWaiter = s.booking?.createdByStaffId === w.id;
        const servedItem = (s.items || []).some((i) => i.addedByStaffId === w.id);
        if (!seatedByWaiter && !servedItem) continue;

        sessionsServed += 1;
        const headcount = s.booking?.partySize && s.booking.partySize > 0 ? s.booking.partySize : 1;
        if (seatedByWaiter) {
          tablesSeated += 1;
          customersAttended += headcount;
        } else {
          // If another waiter seated, still count attendance if no seating waiter matched
          customersAttended += headcount;
        }
        if (s.status === 'CLOSED' && PAID.includes(s.paymentMethod)) {
          revenueGenerated += s.paidTotal ?? 0;
        }
      }

      return {
        id: w.id,
        name: w.name,
        active: w.active,
        customersAttended,
        tablesSeated,
        sessionsServed,
        revenueGenerated,
      };
    })
    .sort((a, b) => b.customersAttended - a.customersAttended || b.sessionsServed - a.sessionsServed);

  const maxVisitsCount = maxVisitCustomers[0]?.visits || 0;

  return {
    month: targetMonth,
    totalPaidBills: monthPaidSessions.length,
    totalMonthlyRevenue,
    uniqueCustomers: allCustomers.length,
    repeatCustomerCount: allCustomers.filter((c) => c.visits >= 2).length,
    repeatVisitsTotal,
    repeatRevenueTotal,
    repeatRevenueSharePercent: totalMonthlyRevenue > 0 ? Math.round((repeatRevenueTotal / totalMonthlyRevenue) * 100) : 0,
    maxVisitsCount,
    repeatedCustomers,
    maxVisitCustomers,
    waiterAttendance: waiterStats,
  };
}

export async function buildPredictions(query = {}, now = new Date()) {
  const lookbackDays = Math.min(365, Math.max(7, Number(query.days) || 90));
  const targetMonth = /^\d{4}-\d{2}$/.test(query.month || '') ? query.month : indiaDate(now).slice(0, 7);
  const since = new Date(+now - lookbackDays * DAY);
  const monthStart = new Date(`${targetMonth}-01T00:00:00+05:30`);
  const nextMonthDate = new Date(monthStart);
  nextMonthDate.setUTCMonth(nextMonthDate.getUTCMonth() + 1);
  const sessionQueryStart = new Date(Math.min(+since, +monthStart));

  const [items, sessions, monthSessions, staff, menuItems, menuCategories, tables] = await Promise.all([
    prisma.orderItem.findMany({
      where: {
        status: 'CONFIRMED',
        sessionId: { not: null },
        createdAt: { gte: since, lte: now },
        session: {
          status: 'CLOSED',
          paymentMethod: { in: PAID },
        },
      },
      select: {
        id: true,
        menuItemId: true,
        sessionId: true,
        nameSnapshot: true,
        priceSnapshot: true,
        discountSnapshot: true,
        qty: true,
        typeSnapshot: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.session.findMany({
      where: {
        status: 'CLOSED',
        paymentMethod: { in: PAID },
        closedAt: { gte: since, lte: now },
      },
      select: {
        id: true,
        createdAt: true,
        closedAt: true,
        paidTotal: true,
        tableId: true,
        booking: { select: { partySize: true, createdAt: true, extraTables: true, customerName: true, customerPhone: true } },
      },
    }),
    prisma.session.findMany({
      where: {
        OR: [
          { closedAt: { gte: monthStart, lt: nextMonthDate } },
          { createdAt: { gte: monthStart, lt: nextMonthDate } },
        ],
        createdAt: { gte: sessionQueryStart },
      },
      select: {
        id: true,
        status: true,
        paymentMethod: true,
        paidTotal: true,
        ownerDeviceId: true,
        createdAt: true,
        closedAt: true,
        booking: {
          select: {
            customerName: true,
            customerPhone: true,
            partySize: true,
            createdByStaffId: true,
          },
        },
        members: {
          select: {
            name: true,
            isOwner: true,
          },
        },
        items: {
          select: {
            nameSnapshot: true,
            qty: true,
            status: true,
            addedByStaffId: true,
          },
        },
      },
    }),
    prisma.staff.findMany({
      select: { id: true, name: true, role: true, active: true },
      orderBy: { name: 'asc' },
    }),
    prisma.menuItem.findMany({
      select: { id: true, name: true, category: true, size: true, type: true, origin: true, active: true },
    }),
    prisma.menuCategory.findMany({
      select: { name: true, type: true },
    }),
    prisma.table.findMany({ select: { id: true, active: true } }),
  ]);

  const predictions = analyzeSalesHistory({
    items,
    sessions,
    menuItems,
    menuCategories,
    lookbackDays,
    now,
  });

  const monthlyStats = computeMonthlyCustomerAndWaiterStats({
    sessions: monthSessions,
    staff,
    month: targetMonth,
    now,
  });

  return {
    ...predictions,
    dailyPlan: computeDailyPlan({ sessions, items, menuItems, tables, staff, now, lookbackDays, classifyFood: classifyFoodSegment }),
    monthlyStats,
  };
}
