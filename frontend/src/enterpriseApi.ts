import { authHeaders } from './auth';
import { CabApproval, CabChangeItem, ComplianceFramework } from './api';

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

export type DeploymentStatus = {
  environment: string;
  runtime: string;
  pid: number;
  port: number;
  uptimeSeconds: number;
  distReady: boolean;
  persistence: {
    engine: string;
    dataDir: string;
    stateFile: string;
    stateBytes: number;
    lastPersistedAt: string | null;
  };
  identityConfig: {
    keycloakConfigured: boolean;
    dbConfigured: boolean;
    tlsMode: string;
  };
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

const DEP_API = (import.meta.env.VITE_API_BASE || '') + '/api/v1/deployment';

export async function getDeploymentStatus(): Promise<DeploymentStatus> {
  const r = await fetch(`${DEP_API}/status`, { headers: await authHeaders() });
  if (!r.ok) throw new Error(`Deployment API unavailable (${r.status})`);
  return r.json();
}

export async function createDeploymentBackup(tag = 'live'): Promise<{ backup: BackupSnapshot; status: DeploymentStatus }> {
  const r = await fetch(`${DEP_API}/backup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ tag }),
  });
  if (!r.ok) throw new Error(`Backup creation failed (${r.status})`);
  return r.json();
}

export async function restoreDeploymentBackup(filename: string): Promise<{ restored: string; status: DeploymentStatus }> {
  const r = await fetch(`${DEP_API}/restore`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ filename }),
  });
  if (!r.ok) throw new Error(`Backup restore failed (${r.status})`);
  return r.json();
}

export async function runDeploymentPreflight(): Promise<{ ranAt: string; checks: PreflightCheck[] }> {
  const r = await fetch(`${DEP_API}/preflight`, {
    method: 'POST',
    headers: await authHeaders(),
  });
  if (!r.ok) throw new Error(`Preflight verification failed (${r.status})`);
  return r.json();
}

