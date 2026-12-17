import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const PAYLOAD_PREFIX = 'v1:';

let cachedKeyEntry = null;

/**
 * Resolve the persistent data directory path (defaults to `<cwd>/data`).
 */
export function getDataDir() {
  if (process.env.DATA_DIR) {
    return path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR);
  }
  return path.join(/*turbopackIgnore: true*/ process.cwd(), 'data');
}

/**
 * Create the persistent data directory if it does not yet exist.
 */
export function ensureDataDir() {
  const dir = getDataDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Derive a 32-byte AES-256 key from `APP_SECRET`, or generate and persist
 * a fallback secret inside `<dataDir>/.secret` so container restarts preserve sessions.
 */
export function getSecretKey() {
  const envSecret = process.env.APP_SECRET ? process.env.APP_SECRET.trim() : '';
  const dataDir = getDataDir();
  const cacheKey = `${envSecret ? 'env:' + envSecret : 'file:' + dataDir}`;

  if (cachedKeyEntry && cachedKeyEntry.cacheKey === cacheKey) {
    return cachedKeyEntry.key;
  }

  let rawSecret = envSecret;

  if (!rawSecret) {
    ensureDataDir();
    const secretFile = path.join(dataDir, '.secret');

    if (!fs.existsSync(secretFile)) {
      const generated = crypto.randomBytes(32).toString('hex');
      try {
        fs.writeFileSync(secretFile, `${generated}\n`, {
          encoding: 'utf8',
          flag: 'wx',
          mode: 0o600,
        });
      } catch (err) {
        // Another concurrent request may have created the file first.
        if (err && err.code !== 'EEXIST') {
          throw err;
        }
      }
    }

    rawSecret = fs.readFileSync(secretFile, 'utf8').trim();
    if (!rawSecret) {
      throw new Error('Persisted .secret file is empty');
    }
  }

  const key = crypto.createHash('sha256').update(rawSecret).digest();
  cachedKeyEntry = { cacheKey, key };
  return key;
}

/**
 * Encrypt UTF-8 plaintext using AES-256-GCM.
 */
export function encrypt(plaintext) {
  const key = getSecretKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plaintext), 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${PAYLOAD_PREFIX}${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

/**
 * Decrypt an AES-256-GCM payload created by `encrypt()`.
 */
export function decrypt(payload) {
  if (typeof payload !== 'string' || !payload.startsWith(PAYLOAD_PREFIX)) {
    throw new Error('Invalid encrypted payload format');
  }

  const parts = payload.slice(PAYLOAD_PREFIX.length).split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }

  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64url');
  const authTag = Buffer.from(tagB64, 'base64url');
  const ciphertext = Buffer.from(dataB64, 'base64url');

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error('Invalid encryption metadata length');
  }

  const key = getSecretKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Encrypt a JSON-serializable value.
 */
export function encryptJson(obj) {
  return encrypt(JSON.stringify(obj));
}

/**
 * Decrypt and parse a JSON payload.
 */
export function decryptJson(payload) {
  return JSON.parse(decrypt(payload));
}

const SCRYPT_PREFIX = 'scrypt:v1:';
const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

/**
 * Derive an irreversible salted scrypt hash for an admin secret key.
 */
export function hashSecretOneWay(secret) {
  const input = String(secret ?? '');
  if (!input) {
    throw new Error('Secret key must not be empty');
  }
  const salt = crypto.randomBytes(32);
  const derived = crypto.scryptSync(input, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  });
  return `${SCRYPT_PREFIX}${SCRYPT_N}:${SCRYPT_R}:${SCRYPT_P}:${salt.toString('base64url')}:${derived.toString('base64url')}`;
}

/**
 * Verify a candidate secret against a stored scrypt hash using timing-safe comparison.
 */
export function verifySecretOneWay(secret, encodedHash) {
  if (typeof secret !== 'string' || !secret) return false;
  if (typeof encodedHash !== 'string' || !encodedHash.startsWith(SCRYPT_PREFIX)) {
    return false;
  }

  const parts = encodedHash.slice(SCRYPT_PREFIX.length).split(':');
  if (parts.length !== 5) return false;

  const n = Number.parseInt(parts[0], 10);
  const r = Number.parseInt(parts[1], 10);
  const p = Number.parseInt(parts[2], 10);
  const saltB64 = parts[3];
  const hashB64 = parts[4];

  if (
    !Number.isInteger(n) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    n < 1024 ||
    r < 1 ||
    p < 1 ||
    !saltB64 ||
    !hashB64
  ) {
    return false;
  }

  try {
    const salt = Buffer.from(saltB64, 'base64url');
    const expected = Buffer.from(hashB64, 'base64url');
    if (salt.length < 16 || expected.length < 32) return false;

    const derived = crypto.scryptSync(secret, salt, expected.length, {
      N: n,
      r,
      p,
      maxmem: SCRYPT_MAXMEM,
    });

    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Compute a short non-sensitive fingerprint of an encoded hash so vault session
 * cookies can be invalidated automatically whenever the secret key changes.
 */
export function hashFingerprint(encodedHash) {
  if (typeof encodedHash !== 'string' || !encodedHash) return '';
  return crypto
    .createHash('sha256')
    .update(encodedHash)
    .digest('hex')
    .slice(0, 16);
}
