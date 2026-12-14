import crypto from 'node:crypto';
import {
  buildOtpAuthUri,
  generateTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from './mfaService.js';

export { buildOtpAuthUri, generateTotpCode, generateTotpSecret, verifyTotpCode };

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

const revokedTokenIds = new Set();
const sessionStates = new Map();

export function revokeToken(jti) {
  if (jti) {
    const key = String(jti);
    revokedTokenIds.add(key);
    sessionStates.delete(key);
  }
}

export function getSessionState(jti) {
  if (!jti) return null;
  return sessionStates.get(String(jti)) || null;
}

export function updateSessionMfaVerified(jti, verified = true) {
  if (!jti) return null;
  const existing = sessionStates.get(String(jti));
  if (!existing) return null;
  existing.mfaVerified = Boolean(verified);
  existing.updatedAt = new Date().toISOString();
  return existing;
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
  if (body.tokenType === 'SESSION') {
    if (sessionStates.size > 5000) {
      for (const [key, val] of sessionStates) {
        if (val.exp < nowSec) sessionStates.delete(key);
      }
    }
    sessionStates.set(String(body.jti), {
      jti: String(body.jti),
      sub: body.sub,
      email: body.email,
      role: body.role,
      mfaVerified: Boolean(body.mfaVerified),
      exp: body.exp,
      updatedAt: new Date().toISOString(),
    });
  }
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
    if (claims.tokenType === 'SESSION' && claims.jti) {
      const state = sessionStates.get(String(claims.jti));
      if (state) {
        return {
          ...claims,
          mfaVerified: Boolean(state.mfaVerified),
        };
      }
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
