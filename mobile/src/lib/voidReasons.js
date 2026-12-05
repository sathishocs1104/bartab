// Return / cancellation reasons grouped by the item's menu type.
const COMMON = ['Ordered by mistake', 'Customer cancelled', 'Item unavailable'];

export const VOID_REASONS = {
  BAR: ['Wrong drink served', 'Wrong brand or measure', 'Drink spilled', 'Drink quality issue', ...COMMON],
  FOOD: ['Wrong dish served', 'Food quality issue', 'Food served cold', 'Preparation not as requested', 'Order delayed', ...COMMON],
  BEVERAGES: ['Wrong beverage served', 'Beverage spilled', 'Beverage quality issue', ...COMMON],
  TOBACCO: ['Wrong item served', 'Damaged item', ...COMMON],
};

export const voidReasonsFor = (type) => VOID_REASONS[type] || COMMON;
