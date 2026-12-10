/**
 * Format integer paise as Indian Rupees (e.g. 15000 -> "₹150").
 */
export function rupees(paise = 0) {
  const v = Number(paise || 0) / 100;
  return (
    '₹' +
    v.toLocaleString('en-IN', {
      minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}

export function timeOf(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function dateOf(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function dateInIndia() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function displayDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value.split('-').reverse().join('-') : value;
}

export const MENU_TYPE_ICON = {
  BAR: '🍸',
  FOOD: '🍽️',
  BEVERAGES: '🥤',
  TOBACCO: '🚬',
};

export const menuTypeIcon = (type) => MENU_TYPE_ICON[type] || '🍽️';

export const subCategoryEmoji = (category = '', type = 'BAR') => {
  const c = category.toLowerCase();
  if (type === 'BEVERAGES') {
    if (/water/.test(c)) return '💧';
    if (/fresh/.test(c)) return '🍊';
    if (/juice/.test(c)) return '🧃';
    if (/energy/.test(c)) return '⚡';
    return '🥤';
  }
  if (type === 'FOOD') {
    if (/salad/.test(c)) return '🥗';
    if (/bite|quick|sandwich|burger|roll/.test(c)) return '🥪';
    if (/noodle|chinese main/.test(c)) return '🍜';
    if (/pizza/.test(c)) return '🍕';
    if (/pasta/.test(c)) return '🍝';
    if (/non[- ]?veg/.test(c)) return '🍗';
    if (/starter/.test(c)) return '🍢';
    if (/veg/.test(c)) return '🥦';
    if (/tandoori/.test(c)) return '🍗';
    if (/snack/.test(c)) return '🍟';
    if (/rice|biryani|main|curry/.test(c)) return '🍛';
    if (/dessert|sweet|ice/.test(c)) return '🍨';
    return '🍲';
  }
  if (type === 'TOBACCO') return '🚬';
  if (/beer/.test(c)) return '🍺';
  if (/wine/.test(c)) return '🍷';
  if (/whisk|bourbon|brandy|rum/.test(c)) return '🥃';
  if (/shooter/.test(c)) return '🥂';
  if (/cocktail/.test(c)) return '🍹';
  return '🍸';
};

export const CATEGORY_ICON = {
  Beer: '🍺',
  Beers: '🍺',
  Whisky: '🥃',
  Whiskey: '🥃',
  Brandy: '🥃',
  Rum: '🥃',
  Vodka: '🍸',
  Gin: '🍸',
  Cocktails: '🍹',
  Mocktails: '🥤',
  Shots: '🥂',
  Wine: '🍷',
  'White Wine': '🍷',
  'Red Wine': '🍷',
  'Rosé Wine': '🍷',
  'Sparkling Wine': '🥂',
  Cognac: '🥃',
  Liqueurs: '🥃',
  Water: '💧',
  'Fresh Juices': '🍊',
  'Canned Juices': '🧃',
  'Energy Drinks': '⚡',
  'Food Starters': '🍢',
  'Food Main Course': '🍛',
  'Food Snacks': '🍟',
  'Soft drinks': '🥤',
  Soft: '🥤',
  Starters: '🍢',
  Snacks: '🍟',
  'Chinese Starters Veg': '🥦',
  'Chinese Starters Non Veg': '🍗',
  'Chinese Main Course': '🍜',
  'Tandoori Veg': '🍢',
  'Tandoori Non Veg': '🍗',
  'Unwind Salads': '🥗',
  'Unwind Quick Bites': '🍟',
  'Starters (Veg)': '🥦',
  'Starters (Non Veg)': '🍗',
  'Unwind Signature Platters': '🍗',
  'Unwind Pizza': '🍕',
  'Make Your Own Pasta': '🍝',
  'Wok Tossed': '🍜',
  'Unwind Desi Combos': '🍛',
  Desserts: '🍰',
  'Domestic Beer': '🍺',
  'Imported Beer': '🍺',
  'Main Course': '🍛',
  'Non-Veg Appetizers': '🍗',
  'Veg Appetizers': '🥦',
  'Other Specialties': '🍽️',
  'Pasta & Pizza': '🍕',
  'Soft Beverages': '🥤',
  Tobacco: '🚬',
};

export const categoryIcon = (category = '', type = '') =>
  Object.entries(CATEGORY_ICON).find(([key]) => key.toLowerCase() === category.toLowerCase().trim())?.[1] ||
  (type ? subCategoryEmoji(category, type) : '🍲');

const ICONS = [
  [/beer|kingfisher|\bkf\b|draught|draft|heineken|budweiser|magnum|amstel|british empire|carlsberg|hopper|strangen|tuborg|bira|corona|hoegaarden|erdinger|miller|foster|simba|knock out|haywards|bro code|witbier|lager|pilsner|stout|\bipa\b|\bale\b|white owl|peroni|stella|asahi|leffe|\bpint\b/i, '🍺'],
  [/whisk|scotch|malt|bourbon|stag|blender|jack|antiquity|label|vat ?69|pipers|teachers|black & white|black and white|ballantines|chivas|glenlivet|glenmorange|glenfiddich|talisker|ardmore|bowmore|monkey shoulder|laphro|singleton|aberlour|royal salute|royal challenge|signature|jameson|j&b|grains|suntory|toki|jim ?beam|brandy|morpheus|vsop|\bxo\b|martell|bardient|hobsons|martini|bacardi|old cask|old monk|rum|havana/i, '🥃'],
  [/wine|sula|mateus/i, '🍷'],
  [/mojito|cocktail|long island|liit|bull frog|margarita|cosmopolit|daiquiri|mai tai|sangria|spiced toddy|sex on the beach|whiskey sour|blue hawaii|old fashioned|gin fizz|black russian|tequila sunset|after hours|curry pot|queen bee|mango delight|pisco|london beauty|unicorn peach|basil smash|gin|beefeater|gordond|gordon|bombay|monkey 47|hendrik|roku|smirnoff|absolut|eristoff|grey goose|juno|haku|stolich|breezer/i, '🍹'],
  [/tequila|teresa|sambuca|baileys|kahlua|jager|kamikaze|af 47|captain-52|pirates-78/i, '🥂'],
  [/\bwater\b|mineral|sparkling|bisleri|kinley|aquafina|perrier|evian/i, '💧'],
  [/energy|red ?bull|monster|\bsting\b/i, '⚡'],
  [/noodle/i, '🍜'],
  [/rice/i, '🍚'],
  [/prawn|jinga/i, '🦐'],
  [/fish|vanjaram|pomfret|salmon|tuna/i, '🐟'],
  [/pizza|margherita/i, '🍕'],
  [/pasta|spaghetti|penne/i, '🍝'],
  [/mushroom/i, '🍄'],
  [/cake|pudding|churro|ice ?cream|brownie|tiramisu|gelato/i, '🍰'],
  [/salad/i, '🥗'],
  [/paneer|veg|channa|corn|broccoli|lotus|gobi|aloo|daal|dal|palak|idli|paniyaram|sundal|spanakopita|pappad|kaikari/i, '🥦'],
  [/chicken|starter|tikka|kebab|platter|mutton|tangdi|kozhi|wings|vepudu/i, '🍗'],
  [/egg|omelette/i, '🍳'],
  [/fries|peanut|snack|garlic bread|cheese ball|cheese stick|panko|burger|sandwich|popcorn/i, '🍟'],
  [/gold flake|marlboro|classic|dunhill|benson|tobacco|cigar|hookah|sheesha/i, '🚬'],
  [/coke|coca|pepsi|sprite|fanta|limca|thums|soda|soft|juice|punch|lagoon|tea|coffee|espresso|tonic|ginger ale|fresh lime|lassi|milkshake/i, '🥤'],
];

export const iconFor = (name = '', typeOrCategory = '', fallbackType = '') => {
  const isKnownType = Boolean(MENU_TYPE_ICON[typeOrCategory]);
  const type = fallbackType || (isKnownType ? typeOrCategory : '');
  const category = isKnownType ? '' : typeOrCategory;

  if (type === 'TOBACCO') return '🚬';
  const byName = ICONS.find(([re]) => re.test(name))?.[1];
  if (byName) {
    if (type === 'BEVERAGES' && (byName === '🍷' || byName === '🍹' || byName === '🥃' || byName === '🥂')) return '🥤';
    return byName;
  }
  if (category) return categoryIcon(category, type);
  return MENU_TYPE_ICON[type] || '🍽️';
};

export function elapsedBooking(startedAt, now = Date.now()) {
  const start = new Date(startedAt).getTime();
  if (!startedAt || !Number.isFinite(start)) return null;
  const minutes = Math.max(0, Math.floor((now - start) / 60000));
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export const layoutLabel = (layout = [], seatWord = 'Seat') =>
  layout.map((g) => (g.seats?.length ? `${g.table} · ${seatWord} ${g.seats.join(', ')}` : g.table)).join(' + ');
