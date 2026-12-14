import { generateMfaEnrollment, generateTotpCode, verifyTotpCode } from '../mfaService.js';

/**
 * AuthSecurityService handles TOTP secret enrollment and validation using
 * Google Authenticator-compatible RFC-6238 TOTP (otpauth), as well as
 * updating server-side session state with `mfaVerified: true`.
 */
export class AuthSecurityService {
  constructor({
    findUserById,
    signSessionToken,
    verifySessionToken,
    updateSessionMfaVerified,
    persistState,
    auditLedger,
    nowIso,
  }) {
    this.findUserById = findUserById;
    this.signSessionToken = signSessionToken;
    this.verifySessionToken = verifySessionToken;
    this.updateSessionMfaVerified = updateSessionMfaVerified;
    this.persistState = persistState;
    this.auditLedger = auditLedger;
    this.nowIso = nowIso;
  }

  generateEnrollment(email) {
    return generateMfaEnrollment(email);
  }

  generateCode(secret, timeMs = Date.now()) {
    return generateTotpCode(secret, timeMs);
  }

  validateTotpCode(secret, code, windowSteps = 1) {
    const normalized = String(code || '').trim().replace(/\s+/g, '');
    if (!/^\d{6}$/.test(normalized) || !secret) return false;
    return verifyTotpCode(secret, normalized, windowSteps);
  }

  issueChallengeToken(user, ttlSeconds = 300) {
    return this.signSessionToken(
      {
        sub: user.id,
        email: user.email,
        tokenType: 'MFA_CHALLENGE',
      },
      ttlSeconds
    );
  }

  verifyChallengeCode({ challengeToken, code }) {
    const claims = this.verifySessionToken(String(challengeToken || ''));
    if (!claims || claims.tokenType !== 'MFA_CHALLENGE') {
      return { ok: false, status: 401, error: 'Expired or invalid MFA challenge.' };
    }
    const user = this.findUserById(claims.sub);
    if (!user || user.active === false || !user.mfaSecret) {
      this.auditLedger?.append({
        actor: claims.email || 'unknown',
        actorRole: user?.role || 'UNKNOWN',
        action: 'MFA_VERIFY_FAILED',
        resourceType: 'AUTH',
        resourceId: claims.sub || 'unknown',
        outcome: 'DENIED',
        details: 'MFA verification unavailable for account',
      });
      return {
        ok: false,
        status: 401,
        error: 'MFA verification unavailable for this account.',
      };
    }

    if (!this.validateTotpCode(user.mfaSecret, code, 1)) {
      this.auditLedger?.append({
        actor: claims.email || user.email,
        actorRole: user.role,
        action: 'MFA_VERIFY_FAILED',
        resourceType: 'AUTH',
        resourceId: user.id,
        outcome: 'DENIED',
        details: 'Invalid 6-digit TOTP verification code',
      });
      return {
        ok: false,
        status: 401,
        error: 'Invalid 6-digit TOTP authenticator code.',
      };
    }

    user.lastLoginAt = this.nowIso();
    this.persistState();

    const token = this.signSessionToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      tokenType: 'SESSION',
      mfaVerified: true,
    });

    this.auditLedger?.append({
      actor: user.email,
      actorRole: user.role,
      action: 'LOGIN_MFA_SUCCESS',
      resourceType: 'AUTH',
      resourceId: user.id,
      outcome: 'SUCCESS',
      details: 'Google Authenticator compatible TOTP verified; session updated with mfaVerified=true',
    });

    return { ok: true, token, user };
  }

  verifySessionStepUp({ sessionToken, code }) {
    const claims = this.verifySessionToken(String(sessionToken || ''));
    if (!claims || claims.tokenType !== 'SESSION') {
      return {
        ok: false,
        status: 401,
        error: 'Authentication required. Sign in to BITSCOM first.',
      };
    }

    const user = this.findUserById(claims.sub);
    if (!user || user.active === false) {
      return { ok: false, status: 401, error: 'User session is no longer active.' };
    }

    const secret = user.mfaSecret || user.mfaSecretPending;
    if (!secret) {
      return {
        ok: false,
        status: 400,
        error: 'MFA is not enrolled on this account. Enroll TOTP MFA first.',
      };
    }

    if (!this.validateTotpCode(secret, code, 1)) {
      this.auditLedger?.append({
        actor: user.email,
        actorRole: user.role,
        action: 'MFA_VERIFY_FAILED',
        resourceType: 'AUTH',
        resourceId: user.id,
        outcome: 'DENIED',
        details: 'Invalid 6-digit TOTP verification code for session step-up',
      });
      return {
        ok: false,
        status: 401,
        error: 'Invalid 6-digit TOTP authenticator code.',
      };
    }

    if (!user.mfaSecret && user.mfaSecretPending) {
      user.mfaSecret = user.mfaSecretPending;
      user.mfaSecretPending = null;
      user.mfaEnabled = true;
    }
    user.lastLoginAt = this.nowIso();
    this.persistState();

    this.updateSessionMfaVerified(claims.jti, true);
    const token = this.signSessionToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      tokenType: 'SESSION',
      mfaVerified: true,
    });

    this.auditLedger?.append({
      actor: user.email,
      actorRole: user.role,
      action: 'MFA_SESSION_VERIFIED',
      resourceType: 'AUTH',
      resourceId: user.id,
      outcome: 'SUCCESS',
      details: '6-digit TOTP validated; session state updated to mfaVerified=true',
    });

    return { ok: true, token, user };
  }
}
