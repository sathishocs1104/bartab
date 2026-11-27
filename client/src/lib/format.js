// Money is integer paise everywhere; formatting happens only here.
export function rupees(paise) {
  const v = paise / 100;
  return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
}

export const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const ICONS = [
  [/beer|kingfisher|heineken|budweiser/i, '🍺'],
  [/whisk|stag|blender|jack/i, '🥃'],
  [/mojito|cocktail|long island/i, '🍸'],
  [/chicken|fish|paneer|starter|tikka/i, '🍗'],
  [/fries|peanut|snack/i, '🍟'],
  [/coke|soda|soft/i, '🥤'],
];
export const iconFor = (s) => ICONS.find(([re]) => re.test(s))?.[1] ?? '🍽️';
export const CATEGORY_ICON = { Beer: '🍺', Whisky: '🥃', Cocktails: '🍸', Starters: '🍗', Snacks: '🍟', Soft: '🥤' };
