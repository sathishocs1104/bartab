import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const MENU = [
  ['Kingfisher Strong', 25000, 'Beer'],
  ['Heineken', 35000, 'Beer'],
  ['Budweiser Magnum', 32000, 'Beer'],
  ['Royal Stag 60ml', 18000, 'Whisky'],
  ['Blenders Pride 60ml', 24000, 'Whisky'],
  ['Jack Daniel\'s 60ml', 45000, 'Whisky'],
  ['Mojito', 38000, 'Cocktails'],
  ['Long Island Iced Tea', 52000, 'Cocktails'],
  ['Chicken 65', 28000, 'Starters'],
  ['Paneer Tikka', 26000, 'Starters'],
  ['Fish Fingers', 32000, 'Starters'],
  ['Peri Peri Fries', 18000, 'Snacks'],
  ['Masala Peanuts', 9000, 'Snacks'],
  ['Coke', 6000, 'Soft'],
  ['Soda', 4000, 'Soft'],
];

const prod = process.env.NODE_ENV === 'production';

// Sample menu only for local dev (or SEED_SAMPLE_MENU=true). In production the manager builds the menu in the app.
if ((await prisma.menuItem.count()) === 0 && (!prod || process.env.SEED_SAMPLE_MENU === 'true')) {
  await prisma.menuItem.createMany({ data: MENU.map(([name, price, category]) => ({ name, price, category })) });
}

const WEAK = new Set(['1234', '9999', '0000', '1111', '123456', '000000']);
function pinFor(envName, devDefault) {
  const pin = process.env[envName] || (prod ? '' : devDefault);
  if (!/^\d{4,6}$/.test(pin) || (prod && WEAK.has(pin))) {
    console.error(`FATAL: ${envName} must be a 4-6 digit PIN and not a common one (production).`);
    process.exit(1);
  }
  return pin;
}

// Create-only: re-running the seed on every deploy never overwrites a PIN staff changed in the app.
async function staff(name, role, pin) {
  if (await prisma.staff.findUnique({ where: { name } })) return;
  await prisma.staff.create({ data: { name, role, pinHash: await bcrypt.hash(pin, 10) } });
}
const waiter = process.env.WAITER_NAME || 'Venky';
const manager = process.env.MANAGER_NAME || 'Admin';
await staff(waiter, 'WAITER', pinFor('WAITER_PIN', '1234'));
await staff(manager, 'MANAGER', pinFor('MANAGER_PIN', '9999'));

console.log(`\nSeed done. Staff: ${waiter} (waiter), ${manager} (manager).`);
if (!prod) console.log('  Dev PINs: waiter 1234, manager 9999');
console.log('  Tables: none seeded — the manager adds them under Admin → Tables.');
await prisma.$disconnect();
