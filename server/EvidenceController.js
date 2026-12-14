const AUDITOR_AND_SECURITY_OVERSIGHT_ROLES = new Set([
  'Internal Auditor',
  'IS Security Director',
  'IS Security Manager',
  'IS Security Officer',
]);

export function canAccessEvidenceRecord(user, item) {
  if (!user || !item) return false;
  if (AUDITOR_AND_SECURITY_OVERSIGHT_ROLES.has(user.role)) return true;
  if (
    item.uploadedBy &&
    String(item.uploadedBy).toLowerCase() === String(user.email || '').toLowerCase()
  ) {
    return true;
  }
  if (
    user.role === 'System Administrator' &&
    ['DEPLOYMENT', 'PATCH', 'SYSTEM'].includes(item.entityType)
  ) {
    return true;
  }
  if (
    item.entityType === 'CHANGE' &&
    ['Change Manager', 'CAB Member'].includes(user.role)
  ) {
    return true;
  }
  if (item.entityType === 'INCIDENT' && user.role === 'Incident Responder') {
    return true;
  }
  if (item.entityType === 'RISK' && user.role === 'Risk Owner') {
    return true;
  }
  if (item.entityType === 'PATCH' && user.role === 'Patch Administrator') {
    return true;
  }
  return false;
}

function sanitizeDownloadFilename(name) {
  return String(name || 'evidence.dat').replace(/["\r\n\\/]/g, '_');
}

export class EvidenceController {
  constructor({ evidenceVault, auditLedger }) {
    this.evidenceVault = evidenceVault;
    this.repository = evidenceVault.repository;
    this.auditLedger = auditLedger;
  }

  listFiles = (req, res) => {
    const items = this.evidenceVault
      .list({
        entityType: req.query.entityType,
        entityId: req.query.entityId,
      })
      .filter((item) => canAccessEvidenceRecord(req.authUser, item))
      .map(({ storedName: _omitPath, ...publicMeta }) => publicMeta);

    return res.json({
      vaultStorageOutsideWebRoot: true,
      auditorVerifiedAccess: true,
      items,
    });
  };

  uploadFile = (req, res) => {
    try {
      const stored = this.evidenceVault.store({
        entityType: req.body?.entityType,
        entityId: req.body?.entityId,
        filename: req.body?.filename,
        mimeType: req.body?.mimeType,
        base64Content: req.body?.base64Content,
        uploadedBy: req.authUser.email,
      });

      this.auditLedger.append({
        actor: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'EVIDENCE_UPLOADED',
        resourceType: stored.entityType,
        resourceId: stored.entityId,
        outcome: 'SUCCESS',
        details: `${stored.originalName} (${stored.sizeBytes}B, SHA-256 ${stored.sha256.slice(0, 12)})`,
      });

      const { storedName: _omitPath, ...metadata } = stored;
      return res.status(201).json(metadata);
    } catch (err) {
      this.auditLedger.append({
        actor: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'EVIDENCE_BLOCKED',
        resourceType: String(req.body?.entityType || 'EVIDENCE'),
        resourceId: String(req.body?.entityId || 'GENERAL'),
        outcome: 'REJECTED',
        details: err?.message || 'Blocked unsafe upload',
      });
      return res.status(err?.statusCode || 400).json({ error: err?.message || 'Evidence upload failed.' });
    }
  };

  getFileMetadata = (req, res) => {
    const meta = this.evidenceVault.getMetadata(req.params.id);
    if (!meta) return res.status(404).json({ error: 'Evidence file not found.' });
    if (!canAccessEvidenceRecord(req.authUser, meta)) {
      this.auditLedger.append({
        actor: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'EVIDENCE_ACCESS_DENIED',
        resourceType: meta.entityType,
        resourceId: meta.id,
        outcome: 'DENIED',
        details: `Role ${req.authUser.role} denied metadata access to ${meta.originalName}`,
      });
      return res.status(403).json({ error: 'Restricted access: unauthorized evidence record.' });
    }
    const { storedName: _omitPath, ...publicMeta } = meta;
    return res.json(publicMeta);
  };

  verifyFileIntegrity = (req, res) => {
    const meta = this.evidenceVault.getMetadata(req.params.id);
    if (!meta) return res.status(404).json({ error: 'Evidence file not found.' });
    if (!canAccessEvidenceRecord(req.authUser, meta)) {
      this.auditLedger.append({
        actor: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'EVIDENCE_VERIFY_DENIED',
        resourceType: meta.entityType,
        resourceId: meta.id,
        outcome: 'DENIED',
        details: `Role ${req.authUser.role} denied integrity check for ${meta.originalName}`,
      });
      return res.status(403).json({ error: 'Restricted access: unauthorized evidence verification.' });
    }
    try {
      const verified = this.evidenceVault.readVerified(req.params.id);
      if (!verified) return res.status(404).json({ error: 'Evidence file not found on vault disk.' });
      this.auditLedger.append({
        actor: req.authUser.email,
        actorRole: req.authUser.role,
        action: req.authUser.role === 'Internal Auditor' ? 'EVIDENCE_AUDITOR_VERIFIED' : 'EVIDENCE_VERIFIED',
        resourceType: verified.item.entityType,
        resourceId: verified.item.id,
        outcome: 'SUCCESS',
        details: `SHA-256 verified (${verified.item.sha256})`,
      });
      return res.json({
        id: verified.item.id,
        originalName: verified.item.originalName,
        sha256: verified.item.sha256,
        sizeBytes: verified.item.sizeBytes,
        integrityVerified: true,
        vaultStorageOutsideWebRoot: true,
      });
    } catch (err) {
      return res.status(err?.statusCode || 500).json({ error: err?.message || 'Integrity check failed.' });
    }
  };

  downloadFile = (req, res) => {
    try {
      const meta = this.evidenceVault.getMetadata(req.params.id);
      if (!meta) return res.status(404).json({ error: 'Evidence file not found.' });
      if (!canAccessEvidenceRecord(req.authUser, meta)) {
        this.auditLedger.append({
          actor: req.authUser.email,
          actorRole: req.authUser.role,
          action: 'EVIDENCE_DOWNLOAD_DENIED',
          resourceType: meta.entityType,
          resourceId: meta.id,
          outcome: 'DENIED',
          details: `Role ${req.authUser.role} blocked from downloading ${meta.originalName}`,
        });
        return res.status(403).json({ error: 'Restricted access: you are not authorized to download this evidence file.' });
      }

      const found = this.evidenceVault.readVerified(req.params.id);
      if (!found) return res.status(404).json({ error: 'Evidence file not found on secure vault disk.' });

      this.auditLedger.append({
        actor: req.authUser.email,
        actorRole: req.authUser.role,
        action: req.authUser.role === 'Internal Auditor' ? 'EVIDENCE_AUDITOR_DOWNLOAD' : 'EVIDENCE_DOWNLOADED',
        resourceType: found.item.entityType,
        resourceId: found.item.id,
        outcome: 'SUCCESS',
        details: `${found.item.originalName} verified SHA-256 ${found.item.sha256.slice(0, 12)}`,
      });

      const safeFilename = sanitizeDownloadFilename(found.item.originalName);
      res.setHeader('Content-Type', found.item.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
      res.setHeader('X-Evidence-Sha256', found.item.sha256);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      return res.send(found.buffer);
    } catch (err) {
      return res.status(err?.statusCode || 500).json({ error: err?.message || 'Evidence integrity verification failed.' });
    }
  };
}
