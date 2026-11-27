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
