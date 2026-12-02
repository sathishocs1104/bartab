import { FOOD_MENU, FOOD_CATEGORIES } from './foodData.js';
// Source: easy_bar_complete_drinks_menu_mrp_guide.md (user-provided sample).
// Retail MRPs are NOT selling prices. Derived spirit bottle prices are stock OFF until reviewed.
// Food dishes and optional descriptions come from the user-provided Neighborhood Bar menu.
const DRINKS_MENU = [
  {
    "name": "SUNTORY TOKI",
    "category": "Whisky",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SUNTORY TOKI",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 1397700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "GLENLIVET Founder's Reserve",
    "category": "Whisky",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "GLENLIVET Founder's Reserve",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1497500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "GLENLIVET 12 YR",
    "category": "Whisky",
    "size": "30 ml",
    "price": 64900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "GLENLIVET 12 YR",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 1514300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "GLENFIDDICH 12 YRS",
    "category": "Whisky",
    "size": "30 ml",
    "price": 79900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "GLENFIDDICH 12 YRS",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 1864300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "GLENMORANGIE 10 YO",
    "category": "Whisky",
    "size": "30 ml",
    "price": 82900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "GLENMORANGIE 10 YO",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 2072500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "SINGLETON 12 YO",
    "category": "Whisky",
    "size": "30 ml",
    "price": 89900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SINGLETON 12 YO",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 2097700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "GLENFIDDICH 15 YRS",
    "category": "Whisky",
    "size": "30 ml",
    "price": 105900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "GLENFIDDICH 15 YRS",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 2471000,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "KAVALAN (Taiwanese Single Malt)",
    "category": "Whisky",
    "size": "30 ml",
    "price": 139900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "KAVALAN (Taiwanese Single Malt)",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 3264300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BOWMORE (No. 1 / NAS)",
    "category": "Whisky",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BOWMORE (No. 1 / NAS)",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 1397700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BOWMORE 12 YR",
    "category": "Whisky",
    "size": "30 ml",
    "price": 69900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BOWMORE 12 YR",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 1631000,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "LAPHROAIG SELECT",
    "category": "Whisky",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "LAPHROAIG SELECT",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1497500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "LAPHROAIG 10 YR",
    "category": "Whisky",
    "size": "30 ml",
    "price": 69900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "LAPHROAIG 10 YR",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1747500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "TALISKER 10 YEARS",
    "category": "Whisky",
    "size": "30 ml",
    "price": 79900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "TALISKER 10 YEARS",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JURA 10 YO",
    "category": "Whisky",
    "size": "30 ml",
    "price": 99900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JURA 10 YO",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 2331000,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "VAT 69",
    "category": "Whisky",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "VAT 69",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JW RED LABEL",
    "category": "Whisky",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JW RED LABEL",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "100 PIPERS",
    "category": "Whisky",
    "size": "30 ml",
    "price": 33900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "100 PIPERS",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 847500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BALLANTINE'S FINEST",
    "category": "Whisky",
    "size": "30 ml",
    "price": 34900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BALLANTINE'S FINEST",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 872500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BALLANTINE'S 12 YEARS",
    "category": "Whisky",
    "size": "30 ml",
    "price": 34900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BALLANTINE'S 12 YEARS",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 872500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "TEACHER'S HIGHLAND CREAM",
    "category": "Whisky",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "TEACHER'S HIGHLAND CREAM",
    "category": "Whisky",
    "size": "Full bottle · 1000 ml",
    "price": 1330000,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JW RED LABEL LIMITED EDITION",
    "category": "Whisky",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JW RED LABEL LIMITED EDITION",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BLACK & WHITE",
    "category": "Whisky",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BLACK & WHITE",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "J&B RARE",
    "category": "Whisky",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "J&B RARE",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JW BLONDE",
    "category": "Whisky",
    "size": "30 ml",
    "price": 49900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JW BLONDE",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1247500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JW BLACK LABEL",
    "category": "Whisky",
    "size": "30 ml",
    "price": 52900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JW BLACK LABEL",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1322500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "CHIVAS REGAL 12 YR",
    "category": "Whisky",
    "size": "30 ml",
    "price": 64900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "CHIVAS REGAL 12 YR",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1622500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JW DOUBLE BLACK",
    "category": "Whisky",
    "size": "30 ml",
    "price": 69900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JW DOUBLE BLACK",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1747500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "CHIVAS REGAL 15 YR",
    "category": "Whisky",
    "size": "30 ml",
    "price": 89900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "CHIVAS REGAL 15 YR",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 2247500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "COPPER DOG SPEYSIDE",
    "category": "Whisky",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "COPPER DOG SPEYSIDE",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 1397700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "MONKEY SHOULDER",
    "category": "Whisky",
    "size": "30 ml",
    "price": 72900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "MONKEY SHOULDER",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 1701000,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JAMESON",
    "category": "Whisky",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JAMESON",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JAMESON BLACK (Black Barrel)",
    "category": "Whisky",
    "size": "30 ml",
    "price": 55900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JAMESON BLACK (Black Barrel)",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1397500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BUSHMILLS (Original)",
    "category": "Whisky",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BUSHMILLS (Original)",
    "category": "Whisky",
    "size": "Full bottle · 700 ml",
    "price": 1397700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JACK DANIEL HONEY",
    "category": "Whisky",
    "size": "30 ml",
    "price": 49900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JACK DANIEL HONEY",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1247500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JACK DANIEL FIRE",
    "category": "Whisky",
    "size": "30 ml",
    "price": 49900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JACK DANIEL FIRE",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1247500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JACK DANIELS (Old No. 7)",
    "category": "Whisky",
    "size": "30 ml",
    "price": 58900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JACK DANIELS (Old No. 7)",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1472500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "GENTLEMAN JACK",
    "category": "Whisky",
    "size": "30 ml",
    "price": 72900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "GENTLEMAN JACK",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1822500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JACK DANIEL BARREL (Single Barrel Select)",
    "category": "Whisky",
    "size": "30 ml",
    "price": 129900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JACK DANIEL BARREL (Single Barrel Select)",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 3247500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JIM BEAM (White)",
    "category": "Whisky",
    "size": "30 ml",
    "price": 49900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JIM BEAM (White)",
    "category": "Whisky",
    "size": "Full bottle · 1000 ml",
    "price": 1663300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JIM BEAM BLACK EXTRA AGED",
    "category": "Whisky",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JIM BEAM BLACK EXTRA AGED",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1497500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "MAKER'S MARK",
    "category": "Whisky",
    "size": "30 ml",
    "price": 78900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "MAKER'S MARK",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 1972500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "ANTIQUITY BLUE",
    "category": "Whisky",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ANTIQUITY BLUE",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "SIGNATURE",
    "category": "Whisky",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SIGNATURE",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "ROYAL CHALLENGE",
    "category": "Whisky",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ROYAL CHALLENGE",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "1848 WHISKY",
    "category": "Whisky",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "1848 WHISKY",
    "category": "Whisky",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "MALIBU (Coconut Liqueur)",
    "category": "Rum",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "MALIBU (Coconut Liqueur)",
    "category": "Rum",
    "size": "Full bottle · 700 ml",
    "price": 931000,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "KRAKEN (Black Spiced Rum)",
    "category": "Rum",
    "size": "30 ml",
    "price": 49900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "KRAKEN (Black Spiced Rum)",
    "category": "Rum",
    "size": "Full bottle · 700 ml",
    "price": 1164300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "OLD MONK",
    "category": "Rum",
    "size": "30 ml",
    "price": 24900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "OLD MONK",
    "category": "Rum",
    "size": "Full bottle · 750 ml",
    "price": 622500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BACARDI WHITE (Carta Blanca)",
    "category": "Rum",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BACARDI WHITE (Carta Blanca)",
    "category": "Rum",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BACARDI BLACK",
    "category": "Rum",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BACARDI BLACK",
    "category": "Rum",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BACARDI LEMON (Limón)",
    "category": "Rum",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BACARDI LEMON (Limón)",
    "category": "Rum",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "ROBERTO CAVALLI BLACK (Night Edition)",
    "category": "Vodka",
    "size": "30 ml",
    "price": 99900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ROBERTO CAVALLI BLACK (Night Edition)",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 2497500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "GREY GOOSE",
    "category": "Vodka",
    "size": "30 ml",
    "price": 79900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "GREY GOOSE",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 1997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BELVEDERE",
    "category": "Vodka",
    "size": "30 ml",
    "price": 79900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BELVEDERE",
    "category": "Vodka",
    "size": "Full bottle · 700 ml",
    "price": 1864300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "ABSOLUT CITRON",
    "category": "Vodka",
    "size": "30 ml",
    "price": 44900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ABSOLUT CITRON",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 1122500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "ABSOLUT MANDRIN",
    "category": "Vodka",
    "size": "30 ml",
    "price": 44900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ABSOLUT MANDRIN",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 1122500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "ABSOLUT RASPBERRI",
    "category": "Vodka",
    "size": "30 ml",
    "price": 44900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ABSOLUT RASPBERRI",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 1122500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "ABSOLUT BLUE (Original)",
    "category": "Vodka",
    "size": "30 ml",
    "price": 44900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ABSOLUT BLUE (Original)",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 1122500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "KETEL ONE",
    "category": "Vodka",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "KETEL ONE",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "STOLICHNAYA LATVIA",
    "category": "Vodka",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "STOLICHNAYA LATVIA",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "SMIRNOFF (Red)",
    "category": "Vodka",
    "size": "30 ml",
    "price": 34900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SMIRNOFF (Red)",
    "category": "Vodka",
    "size": "Full bottle · 1000 ml",
    "price": 1163300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JUNO (Pure Distilled)",
    "category": "Vodka",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JUNO (Pure Distilled)",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "ERISTOFF",
    "category": "Vodka",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ERISTOFF",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "MAGIC MOMENTS (Grain)",
    "category": "Vodka",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "MAGIC MOMENTS (Grain)",
    "category": "Vodka",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "HICHIKI (Hichki Gin)",
    "category": "Gin",
    "size": "30 ml",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "HICHIKI (Hichki Gin)",
    "category": "Gin",
    "size": "Full bottle · 750 ml",
    "price": 747500,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BOMBAY SAPPHIRE",
    "category": "Gin",
    "size": "30 ml",
    "price": 34900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BOMBAY SAPPHIRE",
    "category": "Gin",
    "size": "Full bottle · 750 ml",
    "price": 872500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "TANQUERAY",
    "category": "Gin",
    "size": "30 ml",
    "price": 34900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "TANQUERAY",
    "category": "Gin",
    "size": "Full bottle · 750 ml",
    "price": 872500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BLACK GIN (Ginebra San Miguel Premium Black Gin)",
    "category": "Gin",
    "size": "30 ml",
    "price": 34900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BLACK GIN (Ginebra San Miguel Premium Black Gin)",
    "category": "Gin",
    "size": "Full bottle · 750 ml",
    "price": 872500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "GORDON'S",
    "category": "Gin",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "GORDON'S",
    "category": "Gin",
    "size": "Full bottle · 750 ml",
    "price": 997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "BEEFEATER",
    "category": "Gin",
    "size": "30 ml",
    "price": 39900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "BEEFEATER",
    "category": "Gin",
    "size": "Full bottle · 750 ml",
    "price": 997500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "HENDRICK'S",
    "category": "Gin",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "HENDRICK'S",
    "category": "Gin",
    "size": "Full bottle · 700 ml",
    "price": 1397700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "ROKU (Japanese Craft Gin)",
    "category": "Gin",
    "size": "30 ml",
    "price": 64900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ROKU (Japanese Craft Gin)",
    "category": "Gin",
    "size": "Full bottle · 700 ml",
    "price": 1514300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "THE BOTANIST (Islay Dry Gin)",
    "category": "Gin",
    "size": "30 ml",
    "price": 99900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "THE BOTANIST (Islay Dry Gin)",
    "category": "Gin",
    "size": "Full bottle · 700 ml",
    "price": 2331000,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "MARTELL VS",
    "category": "Cognac",
    "size": "30 ml",
    "price": 79900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "MARTELL VS",
    "category": "Cognac",
    "size": "Full bottle · 700 ml",
    "price": 1864300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "MARTELL VSOP",
    "category": "Cognac",
    "size": "30 ml",
    "price": 89900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "MARTELL VSOP",
    "category": "Cognac",
    "size": "Full bottle · 700 ml",
    "price": 2097700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "HENNESSY VS",
    "category": "Cognac",
    "size": "30 ml",
    "price": 99900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "HENNESSY VS",
    "category": "Cognac",
    "size": "Full bottle · 700 ml",
    "price": 2331000,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "HENNESSY VSOP",
    "category": "Cognac",
    "size": "30 ml",
    "price": 149900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "HENNESSY VSOP",
    "category": "Cognac",
    "size": "Full bottle · 700 ml",
    "price": 3497700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "AMARULA (Cream Liqueur)",
    "category": "Liqueurs",
    "size": "30 ml",
    "price": 44900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "AMARULA (Cream Liqueur)",
    "category": "Liqueurs",
    "size": "Full bottle · 750 ml",
    "price": 1122500,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "CACHACA (Brazilian Sugarcane Spirit)",
    "category": "Liqueurs",
    "size": "30 ml",
    "price": 44900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "CACHACA (Brazilian Sugarcane Spirit)",
    "category": "Liqueurs",
    "size": "Full bottle · 700 ml",
    "price": 1047700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "KAHLUA (Coffee Liqueur)",
    "category": "Liqueurs",
    "size": "30 ml",
    "price": 49900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "KAHLUA (Coffee Liqueur)",
    "category": "Liqueurs",
    "size": "Full bottle · 700 ml",
    "price": 1164300,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "JAGERMEISTER (Herbal Liqueur)",
    "category": "Liqueurs",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JAGERMEISTER (Herbal Liqueur)",
    "category": "Liqueurs",
    "size": "Full bottle · 700 ml",
    "price": 1397700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "SAMBUCA (Anise Liqueur)",
    "category": "Liqueurs",
    "size": "30 ml",
    "price": 59900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SAMBUCA (Anise Liqueur)",
    "category": "Liqueurs",
    "size": "Full bottle · 700 ml",
    "price": 1397700,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "XENTA ABSENTA (Absinthe)",
    "category": "Liqueurs",
    "size": "30 ml",
    "price": 69900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "XENTA ABSENTA (Absinthe)",
    "category": "Liqueurs",
    "size": "Full bottle · 700 ml",
    "price": 1631000,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": false,
    "priceNote": "Sample bottle price = 30 ml rate × volume / 30. Set your selling price before enabling stock."
  },
  {
    "name": "FRATELLI CHARDONNAY",
    "category": "White Wine",
    "size": "750 ml bottle",
    "price": 179900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Source lists additional tax. Review final selling price before enabling stock."
  },
  {
    "name": "SULA CHENIN BLANC",
    "category": "White Wine",
    "size": "750 ml bottle",
    "price": 399900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SULA SAUVIGNON BLANC",
    "category": "White Wine",
    "size": "750 ml bottle",
    "price": 499900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "CAMAS CHARDONNAY (French White)",
    "category": "White Wine",
    "size": "750 ml bottle",
    "price": 599900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JACOB'S CREEK CHARDONNAY (Australian White)",
    "category": "White Wine",
    "size": "750 ml bottle",
    "price": 599900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "FRATELLI TIN 250ML (TiLT Can)",
    "category": "Red Wine",
    "size": "250 ml can",
    "price": 29900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "FRATELLI MERLOT",
    "category": "Red Wine",
    "size": "750 ml bottle",
    "price": 179900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Source lists additional tax. Review final selling price before enabling stock."
  },
  {
    "name": "FRATELLI CLASSIC MERLOT",
    "category": "Red Wine",
    "size": "750 ml bottle",
    "price": 179900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "FRATELLI SHIRAZ",
    "category": "Red Wine",
    "size": "750 ml bottle",
    "price": 189900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "FRATELLI CABERNET FRANC SHIRAZ",
    "category": "Red Wine",
    "size": "750 ml bottle",
    "price": 189900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "FRATELLI CABERNET SAUVIGNON",
    "category": "Red Wine",
    "size": "750 ml bottle",
    "price": 289900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SULA CABERNET SHIRAZ",
    "category": "Red Wine",
    "size": "750 ml bottle",
    "price": 499900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "CAMAS SYRAH (French Red)",
    "category": "Red Wine",
    "size": "750 ml bottle",
    "price": 599900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JACOB'S CREEK MERLOT (Australian Red)",
    "category": "Red Wine",
    "size": "750 ml bottle",
    "price": 599900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "JACOB'S CREEK CABERNET SHIRAZ (Australian Red)",
    "category": "Red Wine",
    "size": "750 ml bottle",
    "price": 599900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "MATEUS (Portuguese Rosé)",
    "category": "Rosé Wine",
    "size": "750 ml bottle",
    "price": 529900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SULA ROSÉ",
    "category": "Rosé Wine",
    "size": "750 ml bottle",
    "price": 529900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "NOI SPARKLING (Fratelli Sparkling Wine)",
    "category": "Sparkling Wine",
    "size": "750 ml bottle",
    "price": 329900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": false,
    "priceNote": "Source lists additional tax. Review final selling price before enabling stock."
  },
  {
    "name": "G.H. MUMM CHAMPAGNE (Cordon Rouge Brut)",
    "category": "Sparkling Wine",
    "size": "750 ml bottle",
    "price": 1999900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Imported Beer",
    "category": "Beer",
    "size": "330 ml bottle / can",
    "price": 69900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": "Sample beer listing from guide. Rename to the stocked brand and actual packaging."
  },
  {
    "name": "Imported Beer",
    "category": "Beer",
    "size": "500 ml can",
    "price": 79900,
    "type": "BAR",
    "origin": "IMPORTED",
    "active": true,
    "priceNote": "Sample beer listing from guide. Rename to the stocked brand and actual packaging."
  },
  {
    "name": "Local Beer",
    "category": "Beer",
    "size": "330 ml bottle / can",
    "price": 34900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": "Sample beer listing from guide. Rename to the stocked brand and actual packaging."
  },
  {
    "name": "Local Beer",
    "category": "Beer",
    "size": "650 ml bottle",
    "price": 59900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": "Sample beer listing from guide. Rename to the stocked brand and actual packaging."
  },
  {
    "name": "Draught Beer",
    "category": "Beer",
    "size": "330 ml mug",
    "price": 34900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Draught Beer",
    "category": "Beer",
    "size": "650 ml mug",
    "price": 59900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Draught Beer",
    "category": "Beer",
    "size": "Pitcher",
    "price": 159900,
    "type": "BAR",
    "origin": "LOCAL",
    "active": true,
    "priceNote": "Pitcher volume must be set by manager (guide gives 1.5–1.8 L)."
  },
  {
    "name": "CLASSIC MOJITO",
    "category": "Cocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BAR",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "COSMOPOLITAN",
    "category": "Cocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BAR",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "PINA COLADA",
    "category": "Cocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BAR",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "MARGARITA",
    "category": "Cocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BAR",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "OLD FASHIONED",
    "category": "Cocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BAR",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SPL LONG ISLAND ICED TEA",
    "category": "Cocktails",
    "size": "500 ml",
    "price": 69900,
    "type": "BAR",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SPL LONG ISLAND ICED TEA",
    "category": "Cocktails",
    "size": "1000 ml",
    "price": 129900,
    "type": "BAR",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "VIRGIN MOJITO",
    "category": "Mocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "EGO CLASH",
    "category": "Mocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "HIGH ON CHENNAI",
    "category": "Mocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "PURPLE LADY",
    "category": "Mocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "WURZIG GUAVA",
    "category": "Mocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "VIRGIN MARY",
    "category": "Mocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "ELIXIR",
    "category": "Mocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "SIGNATURE HOT NOT TODDY",
    "category": "Mocktails",
    "size": "Glass",
    "price": 49900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "VEDICA STILL",
    "category": "Water",
    "size": "Bottle",
    "price": 6000,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "VEDICA SPARKLING WATER",
    "category": "Water",
    "size": "Bottle",
    "price": 17500,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Coke",
    "category": "Soft Drinks",
    "size": "Serving",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Diet Coke",
    "category": "Soft Drinks",
    "size": "Serving",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Pepsi",
    "category": "Soft Drinks",
    "size": "Serving",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Diet Pepsi",
    "category": "Soft Drinks",
    "size": "Serving",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "7 Up",
    "category": "Soft Drinks",
    "size": "Serving",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Soda",
    "category": "Soft Drinks",
    "size": "Serving",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Mirinda",
    "category": "Soft Drinks",
    "size": "Serving",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "TONIC WATER",
    "category": "Soft Drinks",
    "size": "Serving",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "GINGER ALE",
    "category": "Soft Drinks",
    "size": "Serving",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Orange Fresh Juice",
    "category": "Fresh Juices",
    "size": "Glass",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Pineapple Fresh Juice",
    "category": "Fresh Juices",
    "size": "Glass",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Watermelon Fresh Juice",
    "category": "Fresh Juices",
    "size": "Glass",
    "price": 12900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Apple Fresh Juice",
    "category": "Fresh Juices",
    "size": "Glass",
    "price": 17900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Sweet Lime Fresh Juice",
    "category": "Fresh Juices",
    "size": "Glass",
    "price": 17900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Papaya Fresh Juice",
    "category": "Fresh Juices",
    "size": "Glass",
    "price": 17900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Orange Juice",
    "category": "Canned Juices",
    "size": "Can",
    "price": 14900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Pineapple Juice",
    "category": "Canned Juices",
    "size": "Can",
    "price": 14900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Apple Juice",
    "category": "Canned Juices",
    "size": "Can",
    "price": 14900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Tomato Juice",
    "category": "Canned Juices",
    "size": "Can",
    "price": 14900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Cranberry Juice",
    "category": "Canned Juices",
    "size": "Can",
    "price": 14900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Guava Juice",
    "category": "Canned Juices",
    "size": "Can",
    "price": 14900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Mango Juice",
    "category": "Canned Juices",
    "size": "Can",
    "price": 14900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "Lychee Juice",
    "category": "Canned Juices",
    "size": "Can",
    "price": 14900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  },
  {
    "name": "RED BULL (250ml Can)",
    "category": "Energy Drinks",
    "size": "250 ml can",
    "price": 27900,
    "type": "BEVERAGES",
    "origin": "NOT_APPLICABLE",
    "active": true,
    "priceNote": ""
  }
];
export const MENU = [...DRINKS_MENU, ...FOOD_MENU];
export const CATEGORIES = [...new Set([...DRINKS_MENU.map((item) => item.category), ...FOOD_CATEGORIES])];
export const CATEGORY_TYPES = Object.fromEntries(CATEGORIES.map((name) => [name, FOOD_CATEGORIES.includes(name) ? 'FOOD' : 'BAR']));
