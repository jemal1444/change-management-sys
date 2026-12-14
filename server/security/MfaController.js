export class MfaController {
  constructor({
    authSecurityService,
    findUserById,
    extractBearerToken,
    signSessionToken,
    updateSessionMfaVerified,
    persistState,
    auditLedger,
    sanitizeUser,
  }) {
    this.authSecurityService = authSecurityService;
    this.findUserById = findUserById;
    this.extractBearerToken = extractBearerToken;
    this.signSessionToken = signSessionToken;
    this.updateSessionMfaVerified = updateSessionMfaVerified;
    this.persistState = persistState;
    this.auditLedger = auditLedger;
    this.sanitizeUser = sanitizeUser;
  }

  enroll = (req, res) => {
    const user = this.findUserById(req.authUser?.id);
    if (!user) {
      return res.status(404).json({ error: 'Persisted user account required for MFA enrollment.' });
    }
    const enrollment = this.authSecurityService.generateEnrollment(user.email);
    user.mfaSecretPending = enrollment.secret;
    this.persistState();
    return res.json({
      secret: enrollment.secret,
      otpauthUri: enrollment.otpauthUri,
    });
  };

  activate = (req, res) => {
    const user = this.findUserById(req.authUser?.id);
    if (!user || !user.mfaSecretPending) {
      return res.status(400).json({ error: 'Start MFA enrollment first.' });
    }
    const code = String(req.body?.code || '').trim().replace(/\s+/g, '');
    if (!this.authSecurityService.validateTotpCode(user.mfaSecretPending, code, 1)) {
      return res.status(400).json({ error: 'Invalid 6-digit TOTP code for enrollment confirmation.' });
    }

    user.mfaSecret = user.mfaSecretPending;
    user.mfaSecretPending = null;
    user.mfaEnabled = true;
    this.persistState();

    if (req.authUser?.jti) {
      this.updateSessionMfaVerified(req.authUser.jti, true);
    }
    const token = this.signSessionToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      tokenType: 'SESSION',
      mfaVerified: true,
    });

    this.auditLedger.append({
      actor: user.email,
      actorRole: user.role,
      action: 'MFA_ENABLED',
      resourceType: 'AUTH',
      resourceId: user.id,
      outcome: 'SUCCESS',
      details: 'Google Authenticator compatible TOTP MFA activated and session state updated',
    });

    return res.json({
      verified: true,
      token,
      mfaVerified: true,
      user: { ...this.sanitizeUser(user), mfaVerified: true },
    });
  };

  verify = (req, res) => {
    const rawCode = req.body?.code ?? req.body?.totpCode ?? '';
    const code = String(rawCode).trim().replace(/\s+/g, '');
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'A valid 6-digit TOTP authenticator code is required.' });
    }

    const challengeToken = String(req.body?.mfaChallengeToken || '').trim();
    if (challengeToken) {
      const result = this.authSecurityService.verifyChallengeCode({ challengeToken, code });
      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.json({
        verified: true,
        token: result.token,
        mfaVerified: true,
        user: { ...this.sanitizeUser(result.user), mfaVerified: true },
      });
    }

    const bearer = this.extractBearerToken(req);
    if (!bearer) {
      return res.status(401).json({ error: 'Authentication or MFA challenge token is required.' });
    }
    const result = this.authSecurityService.verifySessionStepUp({
      sessionToken: bearer,
      code,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }

    return res.json({
      verified: true,
      token: result.token,
      mfaVerified: true,
      user: { ...this.sanitizeUser(result.user), mfaVerified: true },
    });
  };
}
