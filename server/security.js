import crypto from 'node:crypto';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32);

function getSessionSecret() {
  const configured = process.env.BITSCOM_SESSION_SECRET;
  if (configured && configured.length >= 16) {
    return Buffer.from(configured, 'utf8');
  }
  return EPHEMERAL_SESSION_SECRET;
}

export const READ_ONLY_ROLES = new Set(['Internal Auditor', 'Executive']);

export const ADMIN_ROLES = new Set([
  'System Administrator',
  'IS Security Director',
  'IS Security Manager',
]);

export const CHANGE_STAGE_ALLOWED_ROLES = {
  SECURITY: new Set(['IS Security Officer', 'IS Security Manager', 'IS Security Director']),
  BUSINESS: new Set(['Executive', 'Change Manager', 'IS Security Director']),
  TECHNICAL: new Set(['IT Operations', 'Patch Administrator', 'Change Manager', 'IS Security Director']),
  CAB: new Set(['CAB Member', 'Change Manager', 'IS Security Manager', 'IS Security Director']),
};

export const RBAC_ROLE_LIST = [
  'IS Security Director',
  'System Administrator',
  'IS Security Officer',
  'IS Security Manager',
  'Change Requester',
  'Change Manager',
  'CAB Member',
  'Risk Owner',
  'Incident Responder',
  'Patch Administrator',
  'IT Operations',
  'Internal Auditor',
  'Executive',
];

export function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return `scrypt$16384$8$1$${salt}$${derived.toString('hex')}`;
}

export function verifyPassword(plainPassword, storedHash) {
  if (!plainPassword || !storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (!salt || !expectedHex || !Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) {
    return false;
  }
  const actual = crypto.scryptSync(String(plainPassword), salt, 64, { N, r, p });
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

// RFC 4648 Base32 for TOTP MFA secrets
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(str) {
  const clean = String(str || '')
    .toUpperCase()
    .replace(/=+$/g, '')
    .replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

export function buildOtpAuthUri(email, secret) {
  const issuer = encodeURIComponent('BITSCOM');
  const label = encodeURIComponent(`BITSCOM:${email}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function generateTotpCode(secret, timeMs = Date.now(), stepSeconds = 30) {
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / stepSeconds);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret, code, windowSteps = 1, timeMs = Date.now()) {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized) || !secret) return false;
  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const expected = generateTotpCode(secret, timeMs + delta * 30_000);
    if (
      expected.length === normalized.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))
    ) {
      return true;
    }
  }
  return false;
}

const revokedTokenIds = new Set();

export function revokeToken(jti) {
  if (jti) revokedTokenIds.add(String(jti));
}

export function signSessionToken(payload, ttlSeconds = 8 * 3600) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const body = {
    ...payload,
    jti: payload.jti || crypto.randomUUID(),
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const h64 = Buffer.from(JSON.stringify(header)).toString('base64url');
  const b64 = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${h64}.${b64}`)
    .digest('base64url');
  return `${h64}.${b64}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h64, b64, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${h64}.${b64}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (!claims || typeof claims !== 'object') return null;
    if (claims.jti && revokedTokenIds.has(String(claims.jti))) return null;
    if (typeof claims.exp !== 'number' || claims.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

export function canApproveChangeStage(role, stage) {
  if (READ_ONLY_ROLES.has(role)) return false;
  if (role === 'System Administrator') return false; // SoD: SysAdmin cannot approve business changes
  const allowed = CHANGE_STAGE_ALLOWED_ROLES[String(stage || '').toUpperCase()];
  if (!allowed) return false;
  return allowed.has(role);
}

export function canMutateOperation(role) {
  return !READ_ONLY_ROLES.has(role);
}

export function canManageUsersOrBackups(role) {
  return ADMIN_ROLES.has(role);
}
