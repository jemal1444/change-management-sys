import { authHeaders } from './auth';
import { CabApproval, CabChangeItem, ComplianceFramework } from './api';
import type { CabAgendaPack, MasterChangeCalendarData, StandardChangeTemplate } from './changeApi';

export type ImplementationPhase = {
  phase: string;
  name: string;
  outcome: string;
  workstream: string;
  duration: string;
  status: 'COMPLETED' | 'OPERATIONAL' | 'IN_PROGRESS' | 'BASELINE' | 'PLANNED';
  completionPct: number;
  targetView: string;
  objective: string;
  deliverables: string[];
};

export type ReadinessGate = {
  id: string;
  title: string;
  phases: string;
  owner: string;
  done: boolean;
};

export type DeliveryWorkstream = {
  workstream: string;
  duration: string;
  phases: string;
  progressPct: number;
};

export type RbacRole = {
  role: string;
  scope: string;
  sodConstraint: string;
  mfaRequired: boolean;
  activeUsers: number;
};

export type WorkflowDef = {
  id: string;
  name: string;
  module: string;
  version: string;
  stages: string[];
  slaHours: number;
  escalationPolicy: string;
  makerChecker: boolean;
};

export type ApprovalInboxItem = {
  itemType: 'CHANGE_CAB' | 'SECURITY_EXCEPTION';
  id: string;
  key: string;
  title: string;
  requester: string;
  service: string;
  priority: string;
  stage: string;
  status: string;
  due?: string;
};

export type BlackoutWindow = {
  id: string;
  title: string;
  window: string;
  type?: string;
  scope: string;
  reason: string;
};

export type CmdbAsset = {
  assetId: string;
  name: string;
  type: string;
  environment: string;
  zone: string;
  ip: string;
  service: string;
  criticality: string;
  businessOwner: string;
  technicalOwner: string;
  osPlatform: string;
  backupStatus: string;
  patchStatus: string;
  vulnStatus: string;
  eolStatus: string;
  upstream: string[];
  downstream: string[];
  workflowStep?: number;
};

export type DependencyNode = {
  id: string;
  tier: string;
  node: string;
  asset: string;
  zone: string;
  feeds: string;
};

export type VulnerabilityItem = {
  id: string;
  cve: string;
  title: string;
  cvss: number;
  severity: string;
  asset: string;
  service: string;
  internetExposed: boolean;
  exploitability: string;
  status: string;
  slaDaysRemaining: number;
  linkedTicket: string;
  linkedPatch: string;
  linkedChange: string;
  linkedRisk: string;
  owner: string;
  workflowStep?: number;
};

export type ProblemItem = {
  id: string;
  title: string;
  service: string;
  relatedIncidents: string[];
  status: string;
  rootCauseSummary: string;
  fiveWhys: string;
  workaround: string;
  linkedChange: string;
  owner: string;
  workflowStep?: number;
};

export type AuditFinding = {
  id: string;
  title: string;
  framework: string;
  severity: string;
  owner: string;
  targetDate: string;
  status: string;
  evidenceRef: string;
  cap: string;
  workflowStep?: number;
};

export type BankIntegration = {
  id: string;
  name: string;
  category: string;
  purpose: string;
  status: string;
  lastSync: string;
  protocol: string;
};

export type AutomationRule = {
  id: string;
  trigger: string;
  action: string;
  enabled: boolean;
  lastTriggered: string;
  executionsCount: number;
};

export type EnterpriseModuleSpec = {
  code: string;
  name: string;
  purpose: string;
  owner: string;
  activeItems: number;
  attentionText: string;
  status: string;
};

export type CertificateRecord = {
  id: string;
  commonName: string;
  issuer: string;
  asset: string;
  expiresInDays: number;
  status: string;
  autoRenewTicket: string | null;
};

export type SecurityExceptionItem = {
  id: string;
  title: string;
  owner: string;
  approver: string;
  expiresAt: string;
  compensatingControl: string;
  status: string;
};

export type ChangeAuditEvent = {
  id: string;
  changeId: string;
  actor: string;
  action: string;
  details: string;
  occurredAt: string;
};

export type EnterpriseNotification = {
  id: string;
  severity: string;
  module: string;
  target: string;
  title: string;
  detail: string;
  timestamp: string;
};

export type EnterpriseOverviewData = {
  phases: ImplementationPhase[];
  readinessChecklist: ReadinessGate[];
  readinessSummary: { completed: number; total: number; pct: number };
  deliverySchedule: DeliveryWorkstream[];
  rbacRoles: RbacRole[];
  workflows: WorkflowDef[];
  myApprovals: ApprovalInboxItem[];
  allChanges: (CabChangeItem & {
    businessJustification?: string;
    implementationPlan?: string;
    testPlan?: string;
    testEvidenceRef?: string;
    rollbackPlan?: string;
    securityImpact?: string;
    businessImpact?: string;
    businessOwner?: string;
    technicalOwner?: string;
    actualStart?: string | null;
    actualEnd?: string | null;
    auditsCount?: number;
  })[];
  standardChangeCatalog?: StandardChangeTemplate[];
  cabAgenda?: CabAgendaPack;
  changeCalendar?: MasterChangeCalendarData;
  changePolicyMeta?: {
    goNoGoChecklist: { id: string; label: string }[];
    securityChecks: string[];
    verificationAreas: { key: string; label: string; check: string }[];
    pirQuestions: { key: string; label: string }[];
  };
  blackoutWindows: BlackoutWindow[];
  cmdbAssets: CmdbAsset[];
  dependencyFlow: DependencyNode[];
  vulnerabilities: VulnerabilityItem[];
  problems: ProblemItem[];
  frameworks: ComplianceFramework[];
  auditFindings: AuditFinding[];
  integrations: BankIntegration[];
  automationRules: AutomationRule[];
  enterpriseModules: EnterpriseModuleSpec[];
  certificates: CertificateRecord[];
  securityExceptions: SecurityExceptionItem[];
  notifications?: EnterpriseNotification[];
};

const ENT_API = (import.meta.env.VITE_API_BASE || '') + '/api/v1/enterprise';
const CHG_API = (import.meta.env.VITE_API_BASE || '') + '/api/v1/changes';

export async function getEnterpriseOverview(): Promise<EnterpriseOverviewData> {
  const r = await fetch(`${ENT_API}/overview`, { headers: await authHeaders() });
  if (!r.ok) throw new Error(`Enterprise API unavailable (${r.status})`);
  return r.json();
}

export async function toggleReadinessGate(id: string) {
  const r = await fetch(`${ENT_API}/readiness/${encodeURIComponent(id)}/toggle`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(`Unable to update readiness gate (${r.status})`);
  return r.json();
}

export async function remediateVulnerability(id: string) {
  const r = await fetch(`${ENT_API}/vulnerabilities/${encodeURIComponent(id)}/remediate`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(`Unable to advance vulnerability (${r.status})`);
  return r.json();
}

export async function advanceProblem(id: string) {
  const r = await fetch(`${ENT_API}/problems/${encodeURIComponent(id)}/advance`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(`Unable to advance problem (${r.status})`);
  return r.json();
}

export async function updateAuditFinding(id: string, status?: string) {
  const r = await fetch(`${ENT_API}/findings/${encodeURIComponent(id)}/update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ status }),
  });
  if (!r.ok) throw new Error(`Unable to update audit finding (${r.status})`);
  return r.json();
}

export async function decideSecurityException(id: string, decision: 'APPROVE' | 'REJECT') {
  const r = await fetch(`${ENT_API}/exceptions/${encodeURIComponent(id)}/decide`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ decision }),
  });
  if (!r.ok) throw new Error(`Unable to record exception decision (${r.status})`);
  return r.json();
}

export async function toggleAutomationRule(id: string) {
  const r = await fetch(`${ENT_API}/automations/${encodeURIComponent(id)}/toggle`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(`Unable to toggle automation (${r.status})`);
  return r.json();
}

export async function runAutomationRule(id: string) {
  const r = await fetch(`${ENT_API}/automations/${encodeURIComponent(id)}/run`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(`Unable to execute automation (${r.status})`);
  return r.json();
}

export type WorkflowEntityDomain =
  | 'RECORD'
  | 'CHANGE'
  | 'ASSET'
  | 'VULNERABILITY'
  | 'PROBLEM'
  | 'FINDING'
  | 'ALERT';

export async function advanceWorkflowStep(
  domain: WorkflowEntityDomain,
  id: string | number,
  stepIndex: number,
  status?: string
) {
  const base = (import.meta.env.VITE_API_BASE || '') + '/api/v1/workflow/advance';
  const r = await fetch(base, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ domain, id, stepIndex, status }),
  });
  if (!r.ok) throw new Error(`Unable to update workflow stage (${r.status})`);
  return r.json();
}

export async function getChangeHistory(id: string): Promise<ChangeAuditEvent[]> {
  const r = await fetch(`${CHG_API}/${encodeURIComponent(id)}/history`, {
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(`Unable to load change audit history (${r.status})`);
  return r.json();
}

export async function getChangeApprovals(id: string): Promise<CabApproval[]> {
  const r = await fetch(`${CHG_API}/${encodeURIComponent(id)}/approvals`, {
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(`Unable to load change approvals (${r.status})`);
  return r.json();
}

export type BackupSnapshot = {
  filename: string;
  bytes: number;
  sha256: string;
  createdAt: string;
};

export type PreflightCheck = {
  id: string;
  name: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  detail: string;
};

export type AuditChainIntegrity = {
  valid: boolean;
  checkedCount: number;
  brokenAtSeq: number | null;
  latestHash: string;
};

export type AuditLedgerEvent = {
  seq: number;
  id: string;
  occurredAt: string;
  actor: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  outcome: string;
  details: string;
  prevHash: string;
  entryHash: string;
};

export type EvidenceItem = {
  id: string;
  entityType: string;
  entityId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedBy: string;
  uploadedAt: string;
  scanStatus: string;
};

export type ConnectorDelivery = {
  id: string;
  connectorId: string;
  eventType: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  httpStatus?: number | null;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorkersStatus = {
  lastRunAt: string | null;
  runsCount: number;
  slaEscalationsTriggered: number;
  expiryAlertsTriggered: number;
  pirRemindersTriggered: number;
  connectorRetriesProcessed: number;
};

export type DeploymentStatus = {
  environment: string;
  runtime: string;
  pid: number;
  port: number;
  uptimeSeconds: number;
  distReady: boolean;
  persistence: {
    engine: string;
    dbConnected?: boolean;
    appliedMigrations?: string[];
    dataDir: string;
    stateFile: string;
    stateBytes: number;
    lastPersistedAt: string | null;
  };
  identityConfig: {
    authMode: string;
    mfaEnforced?: boolean;
    dbConfigured: boolean;
    tlsMode: string;
  };
  auditChain?: AuditChainIntegrity;
  workers?: WorkersStatus;
  backups: BackupSnapshot[];
  artifacts: {
    systemd: string;
    nginx: string;
    deployScript: string;
    backupScript: string;
    rollbackScript: string;
    healthScript: string;
    readme: string;
  };
};

const API_V1 = (import.meta.env.VITE_API_BASE || '') + '/api/v1';
const DEP_API = `${API_V1}/deployment`;

async function extractError(r: Response, fallback: string): Promise<string> {
  const txt = await r.text().catch(() => '');
  try {
    const parsed = JSON.parse(txt);
    if (parsed?.error) return parsed.error;
  } catch {
    // ignore
  }
  return txt || fallback;
}

export async function getDeploymentStatus(): Promise<DeploymentStatus> {
  const r = await fetch(`${DEP_API}/status`, { headers: await authHeaders() });
  if (!r.ok) throw new Error(await extractError(r, `Deployment API unavailable (${r.status})`));
  return r.json();
}

export async function createDeploymentBackup(tag = 'live'): Promise<{ backup: BackupSnapshot; status: DeploymentStatus }> {
  const r = await fetch(`${DEP_API}/backup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ tag }),
  });
  if (!r.ok) throw new Error(await extractError(r, `Backup creation failed (${r.status})`));
  return r.json();
}

export async function restoreDeploymentBackup(filename: string): Promise<{ restored: string; status: DeploymentStatus }> {
  const r = await fetch(`${DEP_API}/restore`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ filename }),
  });
  if (!r.ok) throw new Error(await extractError(r, `Backup restore failed (${r.status})`));
  return r.json();
}

export async function runDeploymentPreflight(): Promise<{ ranAt: string; checks: PreflightCheck[] }> {
  const r = await fetch(`${DEP_API}/preflight`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Preflight verification failed (${r.status})`));
  return r.json();
}

export type EvidenceListResponse = {
  vaultStorageOutsideWebRoot?: boolean;
  auditorVerifiedAccess?: boolean;
  items: EvidenceItem[];
};

export type EvidenceVerifyResult = {
  id: string;
  originalName: string;
  sha256: string;
  sizeBytes: number;
  integrityVerified: boolean;
  vaultStorageOutsideWebRoot: boolean;
};

const EVID_API = (import.meta.env.VITE_API_BASE || '') + '/api/evidence';

export async function listEvidence(entityType?: string, entityId?: string): Promise<EvidenceListResponse> {
  const params = new URLSearchParams();
  if (entityType) params.set('entityType', entityType);
  if (entityId) params.set('entityId', entityId);
  const qs = params.toString();
  const r = await fetch(`${EVID_API}${qs ? `?${qs}` : ''}`, {
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Evidence list unavailable (${r.status})`));
  return r.json();
}

export async function uploadEvidence(payload: {
  entityType: string;
  entityId: string;
  filename: string;
  mimeType: string;
  base64Content: string;
}): Promise<EvidenceItem> {
  const r = await fetch(`${EVID_API}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(await extractError(r, `Evidence upload rejected (${r.status})`));
  return r.json();
}

export async function verifyEvidenceIntegrity(id: string): Promise<EvidenceVerifyResult> {
  const r = await fetch(`${EVID_API}/${encodeURIComponent(id)}/verify`, {
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Evidence integrity check failed (${r.status})`));
  return r.json();
}

export async function downloadEvidenceFile(id: string, filename: string): Promise<void> {
  const r = await fetch(`${EVID_API}/${encodeURIComponent(id)}/download`, {
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Evidence download failed (${r.status})`));
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function getAuditEvents(
  limit = 40
): Promise<{ events: AuditLedgerEvent[]; integrity: AuditChainIntegrity }> {
  const r = await fetch(`${API_V1}/audit/events?limit=${limit}`, {
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Audit log unavailable (${r.status})`));
  return r.json();
}

export async function verifyAuditChain(): Promise<AuditChainIntegrity> {
  const r = await fetch(`${API_V1}/audit/verify`, {
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Audit verification failed (${r.status})`));
  return r.json();
}

export async function getIntegrationDeliveries(): Promise<{
  deliveries: ConnectorDelivery[];
  workers: WorkersStatus;
}> {
  const r = await fetch(`${API_V1}/integrations/deliveries`, {
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Connector queue unavailable (${r.status})`));
  return r.json();
}

export async function testIntegrationConnector(
  id: string
): Promise<{ delivery: ConnectorDelivery; connector: BankIntegration }> {
  const r = await fetch(`${API_V1}/integrations/${encodeURIComponent(id)}/test`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Connector dispatch failed (${r.status})`));
  return r.json();
}

export async function getWorkersStatus(): Promise<WorkersStatus> {
  const r = await fetch(`${API_V1}/workers/status`, {
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Workers status unavailable (${r.status})`));
  return r.json();
}

export async function runWorkersCycle(): Promise<WorkersStatus> {
  const r = await fetch(`${API_V1}/workers/run`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(await extractError(r, `Worker cycle trigger failed (${r.status})`));
  return r.json();
}
