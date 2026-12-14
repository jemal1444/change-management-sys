import crypto from 'node:crypto';
import * as OTPAuth from 'otpauth';

const DEFAULT_ISSUER = 'BITSCOM';
const TOTP_DIGITS = 6;
const TOTP_PERIOD = 30;
const TOTP_ALGORITHM = 'SHA1';

function createTotpInstance({ email = 'user@bank.local', secret }) {
  return new OTPAuth.TOTP({
    issuer: DEFAULT_ISSUER,
    label: email,
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD,
    secret: OTPAuth.Secret.fromBase32(String(secret || '').toUpperCase().replace(/\s+/g, '')),
  });
}

export function generateTotpSecret() {
  const randomBytes = crypto.randomBytes(20);
  return OTPAuth.Secret.fromHex(randomBytes.toString('hex')).base32;
}

export function buildOtpAuthUri(email, secret) {
  const totp = createTotpInstance({ email, secret });
  return totp.toString();
}

export function generateMfaEnrollment(email) {
  const secret = generateTotpSecret();
  const otpauthUri = buildOtpAuthUri(email, secret);
  return {
    secret,
    otpauthUri,
    issuer: DEFAULT_ISSUER,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD,
    algorithm: TOTP_ALGORITHM,
  };
}

export function generateTotpCode(secret, timeMs = Date.now()) {
  const totp = createTotpInstance({ secret });
  return totp.generate({ timestamp: timeMs });
}

export function verifyTotpCode(secret, code, windowSteps = 1, timeMs = Date.now()) {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized) || !secret) return false;
  try {
    const totp = createTotpInstance({ secret });
    const delta = totp.validate({
      token: normalized,
      window: windowSteps,
      timestamp: timeMs,
    });
    return delta !== null;
  } catch {
    return false;
  }
}

export function createMfaVerificationService({ signToken, verifyToken }) {
  return {
    generateEnrollment(email) {
      return generateMfaEnrollment(email);
    },
    verifyCode(secret, code) {
      return verifyTotpCode(secret, code, 1);
    },
    issueChallengeToken(user, ttlSeconds = 300) {
      return signToken(
        {
          sub: user.id,
          email: user.email,
          tokenType: 'MFA_CHALLENGE',
        },
        ttlSeconds
      );
    },
    verifyChallengeAndIssueSession({ challengeToken, code, findUserById }) {
      const claims = verifyToken(String(challengeToken || ''));
      if (!claims || claims.tokenType !== 'MFA_CHALLENGE') {
        return { ok: false, status: 401, error: 'Expired or invalid MFA challenge.' };
      }
      const user = findUserById(claims.sub);
      if (!user || user.active === false || !user.mfaSecret) {
        return {
          ok: false,
          status: 401,
          error: 'MFA verification unavailable for this account.',
          claims,
          user,
        };
      }
      if (!verifyTotpCode(user.mfaSecret, code, 1)) {
        return {
          ok: false,
          status: 401,
          error: 'Invalid 6-digit TOTP authenticator code.',
          claims,
          user,
        };
      }
      const token = signToken({
        sub: user.id,
        email: user.email,
        role: user.role,
        tokenType: 'SESSION',
        mfaVerified: true,
      });
      return { ok: true, token, user };
    },
  };
}
