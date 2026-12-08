import { currentTenant } from './tenantContext.js';
const prod = process.env.NODE_ENV === 'production';

// In production refuse to start with insecure / placeholder settings.
function required(name, ok = (v) => !!v, why = 'is required') {
  const v = process.env[name];
  if (prod && !ok(v)) {
    console.error(`FATAL: ${name} ${why} in production.`);
    process.exit(1);
  }
  return v;
}

const jwtSecret = required('JWT_SECRET', (v) => v && v.length >= 32 && !v.includes('change-me'), 'must be a random string of 32+ characters');
const upiId = required('UPI_ID', (v) => v && v.includes('@') && v !== 'bartab@upi', 'must be your real UPI ID (e.g. name@bank)');
if (prod && process.env.COOKIE_SECURE !== 'true') {
  console.error('FATAL: COOKIE_SECURE must be "true" in production (device cookie must be Secure).');
  process.exit(1);
}

export const config = {
  prod,
  // Dev/demo only: lets one browser be both staff and customer. Never honoured in production.
  allowStaffScan: !prod && process.env.ALLOW_STAFF_SCAN === 'true',
  port: Number(process.env.PORT || 4100),
  jwtSecret: jwtSecret || 'dev-secret-change-me',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  get upiId() { return currentTenant()?.bar && currentTenant().bar.schemaName !== 'public' ? '' : (upiId || 'bartab@upi'); },
  get upiName() { return currentTenant()?.bar?.name || process.env.UPI_NAME || 'Unwind'; },
  get business() { return currentTenant()?.bar && currentTenant().bar.schemaName !== 'public' ? { name: currentTenant().bar.name, address: '', phone: '', gstin: '' } : {
    name: currentTenant()?.bar?.name || process.env.BUSINESS_NAME || 'Unwind',
    address: process.env.BUSINESS_ADDRESS || '',
    phone: process.env.BUSINESS_PHONE || '',
    gstin: process.env.BUSINESS_GSTIN || '',
  }; },
};
