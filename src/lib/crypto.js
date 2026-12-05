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
