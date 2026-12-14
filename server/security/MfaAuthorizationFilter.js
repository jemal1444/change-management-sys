/**
 * MfaAuthorizationFilter checks server-verified `mfaVerified: true` session status
 * on all sensitive banking and security API routes.
 */
export class MfaAuthorizationFilter {
  constructor({ auditLedger }) {
    this.auditLedger = auditLedger;
  }

  enforce = (req, res, next) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required. Sign in to BITSCOM first.' });
    }
    if (!req.authUser.mfaVerified) {
      this.auditLedger?.append({
        actor: req.authUser.email,
        actorRole: req.authUser.role,
        action: `MFA_REQUIRED_BLOCKED ${req.method} ${req.originalUrl}`,
        resourceType: 'MFA_GUARD',
        resourceId: req.originalUrl,
        outcome: 'DENIED',
        details: 'Sensitive route access blocked until session holds mfaVerified=true',
      });
      return res.status(403).json({
        error: 'MFA-verified session required to access sensitive banking routes.',
        mfaRequired: true,
      });
    }
    return next();
  };

  enforceMutations = (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return next();
    }
    return this.enforce(req, res, next);
  };
}
