// Money is integer paise everywhere; formatting happens only here.
export function rupees(paise) {
  const v = paise / 100;
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
}

export const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const dateOf = (iso) => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' });

export const menuTypeIcon = (type) => ({ BAR: '🍸', FOOD: '🍽️', BEVERAGES: '🥤', TOBACCO: '🚬' }[type] || '🍽️');

export const CATEGORY_ICON = {
  Beer: '🍺', Beers: '🍺', Whisky: '🥃', Whiskey: '🥃', Brandy: '🥃', Rum: '🥃',
  Vodka: '🍸', Gin: '🍸', Cocktails: '🍹', Mocktails: '🥤', Shots: '🥂', Wine: '🍷',
  'White Wine': '🍷', 'Red Wine': '🍷', 'Rosé Wine': '🍷', 'Sparkling Wine': '🥂', Cognac: '🥃', Liqueurs: '🥃', Water: '💧', 'Fresh Juices': '🍊', 'Canned Juices': '🧃', 'Energy Drinks': '⚡', 'Food Starters': '🍢', 'Food Main Course': '🍛', 'Food Snacks': '🍟',
  'Soft drinks': '🥤', Soft: '🥤', Starters: '🍢', Snacks: '🍟',
  'Chinese Starters Veg': '🥦', 'Chinese Starters Non Veg': '🍗',
  'Chinese Main Course': '🍜', 'Tandoori Veg': '🍢', 'Tandoori Non Veg': '🍗',
};
export const categoryIcon = (category = '') => Object.entries(CATEGORY_ICON).find(([key]) => key.toLowerCase() === category.toLowerCase().trim())?.[1] || '🍲';
const ICONS = [
  [/beer|kingfisher|\bkf\b|draught|heineken|budweiser|amstel|british empire|carlsberg|hopper|strangen|tuborg/i, '🍺'],
  [/whisk|stag|blender|jack|antiquity|label|vat 69|pipers|teachers|black & white|ballantines|chivas|glenlivet|royal challenge|signature|brandy|morpheus|vsop|martini|bacardi|old cask|old monk|rum/i, '🥃'],
  [/wine|sula/i, '🍷'],
  [/mojito|cocktail|long island|margarita|gin|smirnoff|absolut|eristoff|gordon|bombay/i, '🍹'],
  [/tequila|sambuca|baileys|kahlua|jagermeister/i, '🥂'],
  [/noodle/i, '🍜'],
  [/rice/i, '🍚'],
  [/prawn/i, '🦐'],
  [/fish/i, '🐟'],
  [/mushroom/i, '🍄'],
  [/paneer|veg|channa|corn/i, '🥦'],
  [/chicken|starter|tikka|kebab|platter/i, '🍗'],
  [/egg/i, '🍳'],
  [/fries|peanut|snack/i, '🍟'],
  [/coke|sprite|soda|soft|juice|water|punch|lagoon/i, '🥤'],
];
export const iconFor = (name = '', typeOrCategory) => {
  if (typeOrCategory && ['BAR', 'FOOD', 'BEVERAGES', 'TOBACCO'].includes(typeOrCategory)) return menuTypeIcon(typeOrCategory);
  return typeOrCategory ? categoryIcon(typeOrCategory) : ICONS.find(([re]) => re.test(name))?.[1] || '🍽️';
};

export function elapsedBooking(startedAt, now = Date.now()) {
  const start = new Date(startedAt).getTime();
  if (!startedAt || !Number.isFinite(start)) return null;
  const minutes = Math.max(0, Math.floor((now - start) / 60000));
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

// "T1 · Seat 3, 4, 5, 6 + T2 · Seat 1, 2" for a party that spans several tables.
export const layoutLabel = (layout = [], seatWord = 'Seat') =>
  layout.map((g) => (g.seats?.length ? `${g.table} · ${seatWord} ${g.seats.join(', ')}` : g.table)).join(' + ');
