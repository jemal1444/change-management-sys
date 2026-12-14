import { canAccessEvidenceRecord, EvidenceController } from './EvidenceController.js';

export { canAccessEvidenceRecord, EvidenceController };

export function createFileManagementController({ evidenceVault, auditLedger }) {
  return new EvidenceController({ evidenceVault, auditLedger });
}
