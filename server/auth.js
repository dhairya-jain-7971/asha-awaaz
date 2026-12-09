// PIN hashing and signed session tokens, using only node:crypto.
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);

export const MAX_FAILED = 5;
export const LOCK_MS = 15 * 60 * 1000;
export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const validPin = (pin) => typeof pin === 'string' && /^\d{4,6}$/.test(pin);

export async function hashPin(pin) {
  const salt = randomBytes(16);
  const key = await scrypt(pin, salt, 32);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPin(pin, stored) {
  if (!validPin(pin) || typeof stored !== 'string') return false;
  const [saltHex, keyHex] = stored.split(':');
  const expected = Buffer.from(keyHex, 'hex');
  const actual = await scrypt(pin, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

const b64 = (buf) => Buffer.from(buf).toString('base64url');

export function signToken(payload, secret, now = Date.now()) {
  const body = b64(JSON.stringify({ ...payload, exp: now + TOKEN_TTL_MS }));
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token, secret, now = Date.now()) {
  if (typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    return payload.exp > now ? payload : null;
  } catch { return null; }
}

/** Phone numbers are compared digits-only, so "+91 00000 00108" and "9100000 00108" match. */
export const normPhone = (p) => String(p ?? '').replace(/\D/g, '');
