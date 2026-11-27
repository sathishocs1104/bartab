import crypto from 'node:crypto';
import { config } from '../config.js';
import { HttpError } from '../errors.js';

const DEVICE_RE = /^[a-f0-9]{48}$/;

export const cookieOptions = () => ({
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: 'lax',
  maxAge: 1000 * 60 * 60 * 24 * 365,
  path: '/',
});

function build({ create }) {
  return (req, res, next) => {
    // Rule 4: any request carrying a staff credential is refused on customer endpoints.
    if (req.headers.authorization) return next(new HttpError(403, 'Staff cannot use customer endpoints'));
    let id = req.cookies?.deviceId;
    if (!DEVICE_RE.test(id || '')) {
      if (!create) return next(new HttpError(401, 'Scan the table QR first'));
      id = crypto.randomBytes(24).toString('hex');
      res.cookie('deviceId', id, cookieOptions());
    }
    req.deviceId = id;
    next();
  };
}

export const requireCustomer = build({ create: false });
export const requireCustomerOrCreate = build({ create: true });

// Anti-fraud: staff login leaves an httpOnly marker cookie on that phone. A waiter must not scan their own QR
// (becoming the "customer" who confirms their own fake items), so scan/join routes refuse marked phones.
export function blockStaffDevice(req, _res, next) {
  if (req.cookies?.staffDevice && !config.allowStaffScan) {
    return next(new HttpError(403, 'This phone is signed in as staff. Customers must use their own phone.'));
  }
  next();
}
