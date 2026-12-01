// Editable DEMO menu inspired by the supplied reference images.
// Prices and serving sizes are examples, not a transcription of an actual bar's tariff.
const rows = [];
const add = (category, name, size, rupees) => rows.push({ category, name, size, price: Math.round(rupees * 100), active: true });
const spirits = {
  Whiskey: [['Antiquity', 140], ['Red Label', 220], ['VAT 69', 180], ['100 Pipers', 200], ['Teachers', 200], ['Black & White', 200], ["Jack Daniel's Tennessee", 320], ["Jack Daniel's Honey", 340], ['Black Label', 350], ['Ballantines', 220], ['Chivas Regal 12 Years', 380], ['Glenlivet', 450], ['Royal Challenge', 120], ['Signature', 130]],
  Brandy: [['Morpheus Blue', 130], ['MC Brandy', 80], ['MC VSOP', 90], ['La Martini', 110], ['1848 Brandy', 120], ['Morpheus XO', 140]],
  Vodka: [['Smirnoff', 150], ['Absolut', 220], ['Eristoff', 120]],
  Rum: [['Bacardi Black', 130], ['Old Cask', 100], ['Old Monk', 100]],
  Gin: [['Gordon’s', 180], ['Bombay Sapphire', 250]],
};
for (const [category, items] of Object.entries(spirits)) {
  for (const [name, price] of items) {
    add(category, name, '30 ml', price);
    add(category, name, '60 ml', price * 2);
  }
}
for (const [name, small, large] of [
  ['British Empire', 140, 250], ['Kingfisher Premium', 150, 260], ['Kingfisher Strong', 160, 280],
  ['Kingfisher Blue', 160, 280], ['Carlsberg', 180, 300], ['Tuborg', 170, 290], ['Amstel', 180, 300],
]) {
  add('Beers', name, '330 ml bottle', small);
  add('Beers', name, '650 ml bottle', large);
}
add('Beers', 'Hopper', '330 ml bottle', 390);
add('Beers', 'Strangen', '330 ml bottle', 390);
for (const [name, price] of [['Mojito', 350], ['Long Island Iced Tea', 500], ['Margarita', 400], ['Whiskey Sour', 400]]) add('Cocktails', name, 'Glass', price);
for (const [name, price] of [['Virgin Mojito', 180], ['Blue Lagoon', 200], ['Fruit Punch', 200]]) add('Mocktails', name, 'Glass', price);
for (const [name, price] of [['Tequila', 200], ['Sambuca', 270], ['Baileys', 300], ['Kahlua', 300], ['Jagermeister', 350]]) add('Shots', name, '30 ml', price);
for (const name of ['Sula Red Wine', 'Sula White Wine']) {
  add('Wine', name, '150 ml glass', 350);
  add('Wine', name, '750 ml bottle', 1600);
}
for (const [name, size, price] of [['Water', '1 litre bottle', 40], ['Coke', '300 ml', 60], ['Sprite', '300 ml', 60], ['Soda', '300 ml', 45], ['Orange Juice', '250 ml', 100]]) add('Soft drinks', name, size, price);
const food = {
  'Chinese Starters Veg': [['Chilli Paneer', 255], ['Chilli Mushroom', 265], ['Chilli Baby Corn', 265], ['Crispy Chilli Veg', 255], ['Crispy Chilli Channa', 275], ['Veg Manchurian', 240], ['Paneer Manchurian', 255], ['Mushroom Manchurian', 275], ['Baby Corn Golden Fry', 275]],
  'Chinese Starters Non Veg': [['Chilli Egg', 170], ['Chilli Chicken', 230], ['Chilli Fish', 255], ['Chilli Prawns', 255], ['Chilli Lamb', 335], ['Crispy Chilli Lamb', 380], ['Garlic Chicken', 275], ['Golden Prawn', 275]],
  'Tandoori Veg': [['Paneer Tikka', 255], ['Mushroom Tikka', 255], ['Hariyali Tikka', 255], ['Veg Platter', 580]],
  'Tandoori Non Veg': [['Chicken Tikka', 295], ['Fish Tikka', 335], ['Prawn Tikka', 335], ['Abu Chilli Kebab', 315], ['Peshawari Kebab', 315], ['Banjara Kebab', 440], ['Seekh Kebab', 440], ['Non Veg Platter', 790]],
  Snacks: [['French Fries', 150], ['Masala Peanuts', 90], ['Chicken 65', 280]],
};
for (const [category, items] of Object.entries(food)) for (const [name, price] of items) add(category, name, 'Plate', price);
for (const [kind, price] of [['Veg', 190], ['Egg', 210], ['Chicken', 230], ['Fish', 265], ['Mixed', 295]]) {
  add('Chinese Main Course', `${kind} Fried Rice`, 'Plate', price);
  add('Chinese Main Course', `${kind} Noodles`, 'Plate', price);
}
export const MENU = rows;
export const CATEGORIES = [...new Set(rows.map((r) => r.category))];
