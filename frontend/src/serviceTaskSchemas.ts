import { RecordType } from './api';
import { MODULE_WORKFLOWS, ModuleWorkflowKey, WorkflowStepDef } from './workflows';

export type TaskFieldDef = {
  id: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'number';
  placeholder?: string;
  options?: string[];
  defaultValue?: string;
};

export type TaskStepDef = {
  step: number;
  code: string;
  label: string;
  ownerRole: string;
  slaHours: number;
  gate?: string;
  isMandatoryGate: boolean;
};

export type ServiceTaskSchema = {
  navKey: string;
  domainGroup: string;
  taskLabel: string;
  subtitle: string;
  recordType: RecordType;
  sideEffectTarget?:
    | 'POLICY'
    | 'SERVICE_REQUEST'
    | 'RESILIENCE_TEST'
    | 'KNOWLEDGE_KB'
    | 'KNOWLEDGE_SOP';
  defaultPriority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  defaultService: string;
  defaultAsset: string;
  defaultOwner: string;
  slaSummary: string;
  mandatoryFields: TaskFieldDef[];
  mandatorySteps: TaskStepDef[];
};

function stepsFromWorkflow(
  wfKey: ModuleWorkflowKey,
  mandatoryCount = 4
): { slaSummary: string; steps: TaskStepDef[] } {
  const wf = MODULE_WORKFLOWS[wfKey];
  return {
    slaSummary: wf.slaSummary,
    steps: wf.steps.map((s: WorkflowStepDef, idx: number) => ({
      step: s.step,
      code: s.code,
      label: s.label,
      ownerRole: s.ownerRole,
      slaHours: s.slaHours,
      gate: s.gate,
      isMandatoryGate: idx < mandatoryCount || Boolean(s.gate && idx < 6),
    })),
  };
}

function customSteps(
  entries: Array<{ label: string; ownerRole: string; slaHours: number; gate?: string; mandatory?: boolean }>
): TaskStepDef[] {
  return entries.map((e, i) => ({
    step: i + 1,
    code: String(i + 1).padStart(2, '0'),
    label: e.label,
    ownerRole: e.ownerRole,
    slaHours: e.slaHours,
    gate: e.gate,
    isMandatoryGate: e.mandatory ?? i < 4,
  }));
}

const CHANGE_FIELDS: TaskFieldDef[] = [
  {
    id: 'changeWindow',
    label: 'Maintenance Window (UTC) *',
    type: 'text',
    placeholder: 'e.g. Saturday 01:00–03:30 UTC (Non-blackout)',
    defaultValue: 'Saturday 01:00–03:00 UTC',
  },
  {
    id: 'rollbackPlan',
    label: 'Verified Rollback Procedure *',
    type: 'textarea',
    placeholder: 'Exact step-by-step revert commands and recovery trigger...',
  },
  {
    id: 'backupRef',
    label: 'Pre-Change Backup / Snapshot ID *',
    type: 'text',
    placeholder: 'e.g. ZFS-SNAP-CBS-202612-Verified',
  },
];

const INCIDENT_FIELDS: TaskFieldDef[] = [
  {
    id: 'channelImpact',
    label: 'Impacted Banking Channel *',
    type: 'select',
    options: ['Core Banking (CBS)', 'Mobile & Internet Banking', 'USSD & Retail Switch', 'SWIFT / RTGS Clearing', 'ATM / Card Network', 'Internal Security Plane'],
    defaultValue: 'Digital Banking',
  },
  {
    id: 'containmentAction',
    label: 'Initial Containment / Mitigation Step *',
    type: 'textarea',
    placeholder: 'Immediate isolation, traffic drain, or WAF rule action...',
  },
  {
    id: 'detectionSource',
    label: 'Detection Source / SIEM Rule *',
    type: 'text',
    placeholder: 'e.g. FortiSIEM Correlation / APM Latency Alert',
    defaultValue: 'FortiSIEM / APM Telemetry',
  },
];

const RISK_FIELDS: TaskFieldDef[] = [
  {
    id: 'likelihood',
    label: 'Inherent Likelihood (1–5) *',
    type: 'select',
    options: ['1 - Rare', '2 - Unlikely', '3 - Moderate', '4 - Likely', '5 - Almost Certain'],
    defaultValue: '4 - Likely',
  },
  {
    id: 'impact',
    label: 'Inherent Business Impact (1–5) *',
    type: 'select',
    options: ['1 - Negligible', '2 - Minor', '3 - Moderate', '4 - Major', '5 - Severe'],
    defaultValue: '4 - Major',
  },
  {
    id: 'treatmentStrategy',
    label: 'Risk Treatment Strategy *',
    type: 'select',
    options: ['MITIGATE', 'TRANSFER', 'AVOID', 'TIME_BOUND_ACCEPT'],
    defaultValue: 'MITIGATE',
  },
];

const COMPLIANCE_FIELDS: TaskFieldDef[] = [
  {
    id: 'frameworkRef',
    label: 'Regulatory / Control Framework *',
    type: 'select',
    options: ['NBE Directives', 'INSA Cybersecurity Baseline', 'SWIFT CSP', 'ISO/IEC 27001:2022', 'PCI-DSS v4.0', 'NIST CSF / 800-53', 'COBIT 2019'],
    defaultValue: 'ISO/IEC 27001:2022',
  },
  {
    id: 'controlId',
    label: 'Control / Clause Reference *',
    type: 'text',
    placeholder: 'e.g. CTRL-CRP-03 / A.8.24',
    defaultValue: 'CTRL-CRP-03',
  },
  {
    id: 'evidenceRef',
    label: 'SHA-256 Evidence / Attestation Note *',
    type: 'text',
    placeholder: 'e.g. EVD-2026-091 or planned collection artifact',
  },
];

const CYBER_FIELDS: TaskFieldDef[] = [
  {
    id: 'iocOrRule',
    label: 'SIEM Alert ID / IOC Indicator *',
    type: 'text',
    placeholder: 'e.g. ALT-9041 / 185.220.x.x / CVE hash',
  },
  {
    id: 'playbookAction',
    label: 'SOAR Containment Playbook *',
    type: 'select',
    options: ['SOAR-01 Endpoint Quarantine', 'SOAR-02 WAF / Firewall Block', 'SOAR-03 PAM Session Terminate', 'DFIR Chain-of-Custody Capture'],
    defaultValue: 'SOAR-01 Endpoint Quarantine',
  },
  {
    id: 'blastRadius',
    label: 'Verified Scope & Affected Hosts *',
    type: 'text',
    placeholder: 'Subnets, VLANs, or identities verified...',
  },
];

const INFRA_FIELDS: TaskFieldDef[] = [
  {
    id: 'networkZone',
    label: 'Network Enclave / Zone *',
    type: 'select',
    options: ['Core Vault Zone', 'DMZ App Tier', 'SWIFT Secure Enclave', 'Security Management', 'Storage Fabric'],
    defaultValue: 'Core Vault Zone',
  },
  {
    id: 'criticalityTier',
    label: 'CMDB Criticality Tier *',
    type: 'select',
    options: ['TIER-0 (Mission Critical)', 'TIER-1 (High Priority)', 'TIER-2 (Standard)'],
    defaultValue: 'TIER-0 (Mission Critical)',
  },
  {
    id: 'baselineCheck',
    label: 'CIS Hardening & Backup Verification *',
    type: 'text',
    placeholder: 'e.g. CIS L2 96% compliant; backup verified <4h',
  },
];

const VULN_PATCH_FIELDS: TaskFieldDef[] = [
  {
    id: 'cveRef',
    label: 'CVE / Advisory Identifier *',
    type: 'text',
    placeholder: 'e.g. CVE-2026-21408 / Oracle PSU Oct 2026',
  },
  {
    id: 'cvssScore',
    label: 'CVSS v3.1 / Exposure Severity *',
    type: 'text',
    placeholder: 'e.g. CVSS 9.1 (Critical) / KEV Listed',
  },
  {
    id: 'remediationSla',
    label: 'Target Remediation & Rescan SLA *',
    type: 'select',
    options: ['48 Hours (Emergency Critical)', '7 Days (High)', '14 Days (Standard)', '30 Days (Planned)'],
    defaultValue: '7 Days (High)',
  },
];

const IAM_FIELDS: TaskFieldDef[] = [
  {
    id: 'entitlementScope',
    label: 'Target System / Privileged Role Scope *',
    type: 'text',
    placeholder: 'e.g. oracle_sysdba on CBS-DB-PROD-01 / RBAC Officer',
  },
  {
    id: 'sodCheck',
    label: 'Segregation of Duties (SoD) Matrix Check *',
    type: 'select',
    options: ['Zero Conflict Verified (Maker-Checker OK)', 'Conflict Mitigated via Dual Custody', 'Revocation / Access Removal Required'],
    defaultValue: 'Zero Conflict Verified (Maker-Checker OK)',
  },
  {
    id: 'mfaControl',
    label: 'MFA & Session Recording Enforcement *',
    type: 'text',
    placeholder: 'TOTP RFC 6238 + PAM Video Recording active',
    defaultValue: 'RFC 6238 TOTP Enforced',
  },
];

const RESILIENCE_FIELDS: TaskFieldDef[] = [
  {
    id: 'targetRto',
    label: 'Recovery Time Objective (RTO) Target *',
    type: 'text',
    placeholder: 'e.g. 20 minutes (Tier-0 Core Banking)',
    defaultValue: '20 minutes',
  },
  {
    id: 'targetRpo',
    label: 'Recovery Point Objective (RPO) Target *',
    type: 'text',
    placeholder: 'e.g. 5 minutes synchronous replication',
    defaultValue: '5 minutes',
  },
  {
    id: 'failoverSite',
    label: 'DR Failover Site / Air-Gap Vault *',
    type: 'text',
    placeholder: 'e.g. Tier-3 Secondary DC / Immutable Air-Gap Vault',
    defaultValue: 'Tier-3 Secondary DC (Active-Passive)',
  },
];

const DEVSECOPS_FIELDS: TaskFieldDef[] = [
  {
    id: 'appOrApi',
    label: 'Banking Application / API Endpoint *',
    type: 'text',
    placeholder: 'e.g. Mobile Banking API Gateway v2.4',
  },
  {
    id: 'scannerGate',
    label: 'SAST / DAST / SCA Security Gate Result *',
    type: 'select',
    options: ['Zero Critical/High (Gate Passed)', 'High Finding Under Remediation SLA', 'Blocked by Critical CVE — Exception Needed'],
    defaultValue: 'Zero Critical/High (Gate Passed)',
  },
  {
    id: 'pipelineRef',
    label: 'Build / Release Tag & Approver *',
    type: 'text',
    placeholder: 'e.g. REL-2026.12.4 / AppSec Verified',
  },
];

const VENDOR_FIELDS: TaskFieldDef[] = [
  {
    id: 'vendorEntity',
    label: 'Third-Party Vendor Legal Entity *',
    type: 'text',
    placeholder: 'e.g. National Telco USSD Gateway',
  },
  {
    id: 'slaLatencyMs',
    label: 'Contractual Response SLA Threshold (ms) *',
    type: 'number',
    placeholder: 'e.g. 250',
    defaultValue: '250',
  },
  {
    id: 'dueDiligenceScope',
    label: 'ISO 27001 / SOC 2 / Exit Plan Scope *',
    type: 'text',
    placeholder: 'e.g. Annual due diligence + mTLS connectivity verified',
  },
];

const AUTOMATION_FIELDS: TaskFieldDef[] = [
  {
    id: 'triggerCondition',
    label: 'Automated Trigger / Webhook Event *',
    type: 'text',
    placeholder: 'e.g. Vendor latency > threshold / Critical SIEM event',
  },
  {
    id: 'targetEndpoint',
    label: 'Target Integration / Playbook Action *',
    type: 'text',
    placeholder: 'e.g. FortiSIEM + SMTP Email Relay + Notification Center',
  },
  {
    id: 'guardrail',
    label: 'Human-in-the-Loop / Rate-Limit Guardrail *',
    type: 'text',
    placeholder: 'e.g. Require maker-checker approval before destructive block',
  },
];

const KNOWLEDGE_ADMIN_FIELDS: TaskFieldDef[] = [
  {
    id: 'docCategory',
    label: 'Governance / Knowledge Category *',
    type: 'text',
    placeholder: 'e.g. Cybersecurity Operations / Core DBA / Audit',
    defaultValue: 'Governance & Operations',
  },
  {
    id: 'reviewCycle',
    label: 'Verification & Attestation Owner *',
    type: 'text',
    placeholder: 'e.g. IS Security Director / Change Manager',
  },
  {
    id: 'auditScope',
    label: 'Operational Runbook / Admin Objective *',
    type: 'textarea',
    placeholder: 'Key procedures, control steps, or configuration audit rationale...',
  },
];

function buildSchema(
  navKey: string,
  domainGroup: string,
  taskLabel: string,
  subtitle: string,
  recordType: RecordType,
  defaultPriority: ServiceTaskSchema['defaultPriority'],
  defaultService: string,
  defaultAsset: string,
  defaultOwner: string,
  mandatoryFields: TaskFieldDef[],
  workflowOrCustom:
    | ModuleWorkflowKey
    | { slaSummary: string; steps: TaskStepDef[] },
  sideEffectTarget?: ServiceTaskSchema['sideEffectTarget']
): ServiceTaskSchema {
  const wfData =
    typeof workflowOrCustom === 'string'
      ? stepsFromWorkflow(workflowOrCustom, 4)
      : workflowOrCustom;
  return {
    navKey,
    domainGroup,
    taskLabel,
    subtitle,
    recordType,
    sideEffectTarget,
    defaultPriority,
    defaultService,
    defaultAsset,
    defaultOwner,
    slaSummary: wfData.slaSummary,
    mandatoryFields,
    mandatorySteps: wfData.steps,
  };
}

const BCP_DR_WF = {
  slaSummary: 'BIA Classify 24h · Plan Validate 48h · Backup Check 4h · Drill Sign-off 72h',
  steps: customSteps([
    { label: 'Process & Dependency Scoping', ownerRole: 'Business Owner', slaHours: 8, gate: 'CMDB Mapped', mandatory: true },
    { label: 'RTO / RPO & MTD Calibration', ownerRole: 'Resilience Lead', slaHours: 16, gate: 'Tier-0 Threshold', mandatory: true },
    { label: 'Replication & Air-Gap Verify', ownerRole: 'Backup & Storage', slaHours: 4, gate: 'SHA-256 Clean', mandatory: true },
    { label: 'DR Runbook Readiness Sign-Off', ownerRole: 'IT Infra Lead', slaHours: 12, gate: 'Runbook Ready', mandatory: true },
    { label: 'Tabletop / Live Failover Drill', ownerRole: 'SRE & Security', slaHours: 24 },
    { label: 'RTO Achievement Audit', ownerRole: 'Internal Audit', slaHours: 48, gate: 'Evidence Archived' },
    { label: 'Corrective Action & Closure', ownerRole: 'BCP Committee', slaHours: 72 },
  ]),
};

const VENDOR_WF = {
  slaSummary: 'Triage 24h · Security DD 5d · SLA Baseline 48h · CISO Risk Sign 72h',
  steps: customSteps([
    { label: 'Vendor Intake & Data Scope', ownerRole: 'Procurement / Biz', slaHours: 12, gate: 'PII/PAN Tagged', mandatory: true },
    { label: 'Security & Cert Verification', ownerRole: 'Third-Party Risk', slaHours: 48, gate: 'ISO/SOC2 Check', mandatory: true },
    { label: 'Response SLA & Connectivity Check', ownerRole: 'NetSec & SRE', slaHours: 24, gate: 'mTLS & Threshold', mandatory: true },
    { label: 'Inherent & Residual Risk Score', ownerRole: 'Risk Officer', slaHours: 24, gate: 'TPRM Matrix', mandatory: true },
    { label: 'Contractual Addendum & Exit Plan', ownerRole: 'Legal / TPRM', slaHours: 72 },
    { label: 'Continuous SLA Breach Watch', ownerRole: 'SOC / NOC', slaHours: 24 },
    { label: 'Periodic Re-Assessment', ownerRole: 'Vendor Risk', slaHours: 720 },
  ]),
};

const IAM_WF = {
  slaSummary: 'Entitlement Scope 4h · SoD Check Immediate · PAM Vault 12h · Dual-Custody 24h',
  steps: customSteps([
    { label: 'Identity & Entitlement Request', ownerRole: 'Line Manager', slaHours: 4, mandatory: true },
    { label: 'Segregation of Duties Check', ownerRole: 'RBAC Engine', slaHours: 2, gate: 'SoD Zero Conflict', mandatory: true },
    { label: 'MFA & Least-Privilege Verify', ownerRole: 'IAM Engineering', slaHours: 8, gate: 'TOTP Active', mandatory: true },
    { label: 'Security Manager Approval', ownerRole: 'IS Security Mgr', slaHours: 12, gate: 'Maker-Checker', mandatory: true },
    { label: 'PAM Vault / Session Provision', ownerRole: 'PAM Admin', slaHours: 12 },
    { label: 'Quarterly Access Certification', ownerRole: 'System Owner', slaHours: 720 },
  ]),
};

const DEVSECOPS_WF = {
  slaSummary: 'App Intake 4h · SAST/DAST Scan 12h · API Guard 24h · Release CAB 24h',
  steps: customSteps([
    { label: 'Release / App Registration', ownerRole: 'AppSec / DevOps', slaHours: 4, mandatory: true },
    { label: 'SAST / SCA Dependency Gate', ownerRole: 'Pipeline Scanner', slaHours: 8, gate: 'Zero Critical CVE', mandatory: true },
    { label: 'DAST & OWASP API Top 10 Check', ownerRole: 'AppSec Team', slaHours: 16, gate: 'WAF / mTLS OK', mandatory: true },
    { label: 'CAB & Release Manager Sign-Off', ownerRole: 'CAB / Release', slaHours: 24, gate: 'Maker-Checker', mandatory: true },
    { label: 'Production Canary Deployment', ownerRole: 'SRE', slaHours: 4 },
    { label: 'Post-Deploy Security Verify', ownerRole: 'SOC / AppSec', slaHours: 12 },
  ]),
};

const AUTO_KNOW_WF = {
  slaSummary: 'Intake 4h · Technical Review 24h · Dual Approval 24h · Audit Archive 12h',
  steps: customSteps([
    { label: 'Task Specification & Scope', ownerRole: 'Operator', slaHours: 4, mandatory: true },
    { label: 'Technical & Security Validation', ownerRole: 'IS Security', slaHours: 16, gate: 'Policy Aligned', mandatory: true },
    { label: 'Owner & Governance Review', ownerRole: 'Module Owner', slaHours: 24, gate: 'Maker-Checker', mandatory: true },
    { label: 'Production Execution / Publish', ownerRole: 'Platform Admin', slaHours: 12, mandatory: true },
    { label: 'Immutable Audit Trail Seal', ownerRole: 'Audit Engine', slaHours: 24 },
  ]),
};

export const SERVICE_TASK_SCHEMAS: Record<string, ServiceTaskSchema> = {
  // 01. Executive Intelligence
  HOME: buildSchema('HOME', '01. Executive Intelligence', 'Command Center Operational Task', 'Initiate cross-domain operational action from executive command.', 'INCIDENT', 'HIGH', 'Core Banking', 'CBS-APP-PROD-01', 'IT Operations Command', INCIDENT_FIELDS, 'INCIDENT'),
  EXECUTIVE: buildSchema('EXECUTIVE', '01. Executive Intelligence', 'Executive Board Risk / Action Directive', 'Log strategic risk or board governance directive.', 'RISK', 'HIGH', 'Enterprise Governance', 'BOARD-RISK-PORTFOLIO', 'Executive Risk Office', RISK_FIELDS, 'RISK'),
  CIO_DASH: buildSchema('CIO_DASH', '01. Executive Intelligence', 'CIO / CTO Technology Delivery Action', 'Register strategic infrastructure, reliability, or delivery initiative.', 'CHANGE', 'HIGH', 'Core Banking', 'CBS-PLATFORM-01', 'Technology Delivery Office', CHANGE_FIELDS, 'CHANGE'),
  CISO_DASH: buildSchema('CISO_DASH', '01. Executive Intelligence', 'CISO Security Posture Exception / Directive', 'Log executive security posture action or control hardening task.', 'RISK', 'CRITICAL', 'IS Security Governance', 'SECURITY-POSTURE-PLANE', 'CISO Office', RISK_FIELDS, 'RISK'),
  SOC: buildSchema('SOC', '01. Executive Intelligence', 'SOC Threat Escalation & Triage Case', 'Escalate active SIEM correlation or perimeter threat event.', 'INCIDENT', 'CRITICAL', 'Perimeter Security', 'FGT-DMZ-01', 'SOC Tier 2', INCIDENT_FIELDS, 'SECURITY_OPS'),
  CHANGE_DASH: buildSchema('CHANGE_DASH', '01. Executive Intelligence', 'Controlled Request for Change (RFC)', 'Submit RFC into maker-checker CAB workflow with rollback & backup proof.', 'CHANGE', 'HIGH', 'Core Banking', 'CBS-DB-PROD-01', 'Change Management', CHANGE_FIELDS, 'CHANGE'),
  RISK_DASH: buildSchema('RISK_DASH', '01. Executive Intelligence', 'Enterprise Risk Register Entry', 'Document inherent risk exposure, scoring matrix, and treatment plan.', 'RISK', 'HIGH', 'Enterprise Risk', 'RISK-PORTFOLIO', 'Risk Owner', RISK_FIELDS, 'RISK'),

  // 02. IT Service Management
  SERVICE_CATALOG: buildSchema('SERVICE_CATALOG', '02. IT Service Management', 'Service Catalog Request & Work Order', 'Create a standardized banking IT service request with SLA & approval gates.', 'TICKET', 'MEDIUM', 'Network Security', 'FGT-DMZ-01', 'Service Desk / NetSec', [
    { id: 'catalogCategory', label: 'Catalog Service Category *', type: 'select', options: ['Firewall Rule & Partner ACL Request', 'TLS / HSM Certificate Issuance', 'Privileged Vault Onboarding', 'DB Read-Only Audit Access', 'AppSec Architecture Review'], defaultValue: 'Firewall Rule & Partner ACL Request' },
    { id: 'justification', label: 'Business & Operational Justification *', type: 'textarea', placeholder: 'Describe banking operational requirement and duration...' },
    { id: 'slaTargetHours', label: 'Contractual Fulfillment SLA (Hours) *', type: 'number', defaultValue: '24' },
  ], 'TICKET', 'SERVICE_REQUEST'),
  INCIDENT: buildSchema('INCIDENT', '02. IT Service Management', 'Banking IT / Service Incident', 'Register incident with severity classification, containment, and RCA handoff.', 'INCIDENT', 'CRITICAL', 'Digital Banking', 'API-GW-PROD', 'Digital Operations', INCIDENT_FIELDS, 'INCIDENT'),
  MAJOR_INCIDENTS: buildSchema('MAJOR_INCIDENTS', '02. IT Service Management', 'Major Incident & War Room Activation', 'Open SEV-1 Major Incident bridge with executive escalation and PIR tracking.', 'INCIDENT', 'CRITICAL', 'Core Banking', 'CBS-DB-PROD-01', 'Incident Command / NOC', INCIDENT_FIELDS, 'INCIDENT'),
  PROBLEMS: buildSchema('PROBLEMS', '02. IT Service Management', 'Problem & Root Cause Analysis (RCA)', 'Track recurring incident clusters, 5-Whys RCA, KEDB workaround, and permanent fix.', 'INCIDENT', 'HIGH', 'Digital Banking', 'API-GW-PROD', 'Problem Management', [
    { id: 'linkedIncidents', label: 'Correlated Incident IDs *', type: 'text', placeholder: 'e.g. INC-2026-00087, INC-2026-00091' },
    { id: 'rootCauseHypothesis', label: 'Initial Root Cause Hypothesis (5-Whys) *', type: 'textarea', placeholder: 'Describe underlying architectural or configuration defect...' },
    { id: 'kedbWorkaround', label: 'Known Error (KEDB) Temporary Workaround *', type: 'text', placeholder: 'Operational workaround while permanent RFC is staged' },
  ], 'PROBLEMS'),
  CHANGE: buildSchema('CHANGE', '02. IT Service Management', 'Request for Change (RFC)', '14-stage maker-checker change control with backup & CAB approval gates.', 'CHANGE', 'HIGH', 'Core Banking', 'CBS-DB-PROD-01', 'Change Operations', CHANGE_FIELDS, 'CHANGE'),
  CALENDAR: buildSchema('CALENDAR', '02. IT Service Management', 'Scheduled Maintenance Window Change', 'Reserve non-blackout change window and verify CMDB collision status.', 'CHANGE', 'MEDIUM', 'Payment Gateway', 'SWIFT-GW-01', 'Release & Change Mgr', CHANGE_FIELDS, 'CHANGE'),
  RELEASE_MGMT: buildSchema('RELEASE_MGMT', '02. IT Service Management', 'Production Release & Deployment Package', 'Register software/infrastructure release with UAT, SAST/DAST, and rollback plan.', 'CHANGE', 'HIGH', 'Digital Banking', 'API-GW-PROD', 'Release Engineering', CHANGE_FIELDS, 'CHANGE'),
  SERVICE_REQUESTS: buildSchema('SERVICE_REQUESTS', '02. IT Service Management', 'IT Service Request & Work Order', 'Log employee or operator service request routed to assigned fulfillment team.', 'TICKET', 'MEDIUM', 'Identity & IAM', 'IAM-IDP-01', 'Service Desk', [
    { id: 'requestCategory', label: 'Fulfillment Queue *', type: 'select', options: ['Network Security', 'PKI Operations', 'IAM Engineering', 'Database Operations', 'AppSec Team'], defaultValue: 'IAM Engineering' },
    { id: 'justification', label: 'Request Justification & Duration *', type: 'textarea', placeholder: 'Specify exact scope and expiry...' },
    { id: 'approverRole', label: 'Required Approver Role *', type: 'text', defaultValue: 'IS Security Officer' },
  ], 'TICKET', 'SERVICE_REQUEST'),
  SLA: buildSchema('SLA', '02. IT Service Management', 'SLA Escalation & Breach Remediation Record', 'Log SLA threshold breach, OLA/vendor escalation, and corrective action.', 'INCIDENT', 'HIGH', 'Core Banking', 'AMQ-CORE-01', 'Service Level Mgr', INCIDENT_FIELDS, 'INCIDENT'),

  // 03. Governance & Compliance
  RISK: buildSchema('RISK', '03. Governance & Compliance', 'Enterprise Technology Risk', 'Register strategic/IT risk with 5x5 inherent matrix and treatment plan.', 'RISK', 'HIGH', 'Enterprise Risk', 'RISK-REGISTER', 'Risk Owner', RISK_FIELDS, 'RISK'),
  IT_RISK_ASSESSMENT: buildSchema('IT_RISK_ASSESSMENT', '03. Governance & Compliance', 'RCSA Domain Risk & Control Self-Assessment', 'Document RCSA inherent/residual score against risk appetite tolerance.', 'RISK', 'HIGH', 'Core Banking', 'CBS-RCSA-PLANE', 'Risk & Control Owner', RISK_FIELDS, 'RISK'),
  COMPLIANCE: buildSchema('COMPLIANCE', '03. Governance & Compliance', 'Regulatory Compliance Assessment', 'Map obligations across NBE, INSA, SWIFT CSP, ISO 27001, PCI-DSS, and NIST.', 'RISK', 'HIGH', 'Regulatory Compliance', 'NBE-ISO-CTRL', 'IS Security Manager', COMPLIANCE_FIELDS, 'COMPLIANCE'),
  AUDIT: buildSchema('AUDIT', '03. Governance & Compliance', 'Audit Finding & CAPA Action', 'Register internal/external audit finding with remediation CAPA and auditor verification.', 'RISK', 'HIGH', 'Internal Audit', 'AUD-2026-FINDING', 'Audit Remediation Lead', COMPLIANCE_FIELDS, 'COMPLIANCE'),
  EVIDENCE_VAULT: buildSchema('EVIDENCE_VAULT', '03. Governance & Compliance', 'Compliance Evidence Intake & Custody Record', 'Log chain-of-custody metadata ahead of SHA-256 immutable vault upload.', 'TICKET', 'MEDIUM', 'Governance & Audit', 'EVIDENCE-VAULT-STORE', 'Control Owner', COMPLIANCE_FIELDS, 'COMPLIANCE'),
  POLICY_MGMT: buildSchema('POLICY_MGMT', '03. Governance & Compliance', 'Governance Policy Draft & Attestation', 'Draft and publish controlled banking policy mapped to regulatory frameworks.', 'TICKET', 'MEDIUM', 'IS Security Governance', 'POLICY-REPOSITORY', 'IS Security Manager', COMPLIANCE_FIELDS, 'COMPLIANCE', 'POLICY'),
  CONTROL_LIBRARY: buildSchema('CONTROL_LIBRARY', '03. Governance & Compliance', 'Reusable Cross-Framework Control', 'Define or test reusable banking security control mapped across frameworks.', 'TICKET', 'MEDIUM', 'Regulatory Compliance', 'CTRL-LIBRARY-01', 'Control Governance', COMPLIANCE_FIELDS, 'COMPLIANCE'),
  REG_CALENDAR: buildSchema('REG_CALENDAR', '03. Governance & Compliance', 'Regulatory Filing & Deadline Obligation', 'Track recurring NBE, INSA, SWIFT, and PCI-DSS submission milestones.', 'TICKET', 'HIGH', 'Regulatory Compliance', 'COMPLIANCE-CALENDAR', 'Compliance Officer', COMPLIANCE_FIELDS, 'COMPLIANCE'),
  APPROVALS: buildSchema('APPROVALS', '03. Governance & Compliance', 'Governance Approval & Exception Request', 'Submit controlled exception or approval item with maker-checker oversight.', 'CHANGE', 'HIGH', 'Core Banking', 'CAB-QUEUE', 'CAB / Security Mgr', CHANGE_FIELDS, 'CHANGE'),

  // 04. Cybersecurity Operations
  SECURITY_OPS: buildSchema('SECURITY_OPS', '04. Cybersecurity Operations', 'SOC Security Operations Case', 'Ingest, triage, and contain active cybersecurity detection case.', 'INCIDENT', 'CRITICAL', 'Perimeter Security', 'FGT-DMZ-01', 'SOC Tier 2', CYBER_FIELDS, 'SECURITY_OPS'),
  SIEM_MGMT: buildSchema('SIEM_MGMT', '04. Cybersecurity Operations', 'SIEM Correlation Rule / Log Source Onboarding', 'Onboard telemetry feed or tune FortiSIEM detection logic.', 'TICKET', 'HIGH', 'SIEM / Log Pipeline', 'FORTISIEM-CORE-01', 'Detection Engineering', CYBER_FIELDS, 'SECURITY_OPS'),
  SOAR_AUTOMATION: buildSchema('SOAR_AUTOMATION', '04. Cybersecurity Operations', 'SOAR Containment Playbook Trigger', 'Authorize or test automated host isolation / IOC blocking workflow.', 'TICKET', 'HIGH', 'SOAR Platform', 'CORTEX-SOAR-01', 'SecOps Automation', CYBER_FIELDS, 'SECURITY_OPS'),
  THREAT_INTEL: buildSchema('THREAT_INTEL', '04. Cybersecurity Operations', 'Threat Intelligence IOC & Blocklist Entry', 'Register Malicious IP/Hash IOC for WAF/Firewall perimeter enforcement.', 'TICKET', 'CRITICAL', 'Perimeter Defense', 'FGT-DMZ-01', 'Threat Intelligence', CYBER_FIELDS, 'SECURITY_OPS'),
  SEC_INVESTIGATIONS: buildSchema('SEC_INVESTIGATIONS', '04. Cybersecurity Operations', 'Digital Forensics (DFIR) Investigation Case', 'Open chain-of-custody DFIR investigation with forensic image preservation.', 'INCIDENT', 'CRITICAL', 'Identity & PAM', 'PAM-VAULT-01', 'DFIR Lead', CYBER_FIELDS, 'SECURITY_OPS'),
  TICKET: buildSchema('TICKET', '04. Cybersecurity Operations', 'Security Service Ticket', 'Controlled security team ticket requiring IS Security approval and fulfillment.', 'TICKET', 'HIGH', 'Information Security', 'SEC-OPS-QUEUE', 'IS Security Officer', CYBER_FIELDS, 'TICKET'),
  SECURITY_AWARENESS: buildSchema('SECURITY_AWARENESS', '04. Cybersecurity Operations', 'Phishing Simulation & Security Training Campaign', 'Schedule mandatory banking staff awareness & phishing resilience exercise.', 'TICKET', 'MEDIUM', 'Human Risk', 'LMS-AWARENESS', 'Security Awareness Lead', [
    { id: 'targetCohort', label: 'Target Staff Cohort *', type: 'text', placeholder: 'e.g. Branch Operations & Treasury Staff', defaultValue: 'All Banking Employees' },
    { id: 'campaignType', label: 'Training / Simulation Type *', type: 'select', options: ['BEC / Wire Fraud Phishing Drill', 'SWIFT & Wire Verification Training', 'Clean Desk & Data Handling Certification'], defaultValue: 'BEC / Wire Fraud Phishing Drill' },
    { id: 'passThreshold', label: 'Target Completion & Pass Rate *', type: 'text', defaultValue: '98% completion within 14 days' },
  ], AUTO_KNOW_WF),

  // 05. IT Infrastructure
  ASSET: buildSchema('ASSET', '05. IT Infrastructure', 'Enterprise Asset & CMDB Configuration Item', 'Register hardware, VM, database, or security appliance into CMDB.', 'ASSET', 'MEDIUM', 'Core Infrastructure', 'NEW-CI-ASSET', 'CMDB Administration', INFRA_FIELDS, 'ASSET'),
  CMDB_GRAPH: buildSchema('CMDB_GRAPH', '05. IT Infrastructure', 'CMDB Service Dependency Relationship', 'Map upstream/downstream dependency link for Tier-0 banking services.', 'ASSET', 'HIGH', 'Core Banking', 'CBS-DEPENDENCY-MAP', 'Enterprise Architecture', INFRA_FIELDS, 'ASSET'),
  NETWORK_MGMT: buildSchema('NETWORK_MGMT', '05. IT Infrastructure', 'Firewall / Network ACL & Segmentation Change', 'Modify perimeter/core firewall rule with security zone verification.', 'CHANGE', 'HIGH', 'Network Security', 'FGT-DMZ-01', 'Network Security', INFRA_FIELDS, 'ASSET'),
  SERVER_MGMT: buildSchema('SERVER_MGMT', '05. IT Infrastructure', 'Server & Windows/Linux EDR Hardening Record', 'Onboard host into EDR telemetry, AV signature watch, and BitLocker compliance.', 'ASSET', 'MEDIUM', 'IT Infrastructure', 'SRV-APP-PROD', 'Server & Endpoint Ops', INFRA_FIELDS, 'ASSET'),
  DATABASE_MGMT: buildSchema('DATABASE_MGMT', '05. IT Infrastructure', 'Database Security & TDE/DAM Governance', 'Register Oracle/PostgreSQL instance under DAM auditing, TDE, and backup validation.', 'ASSET', 'HIGH', 'Core Banking', 'CBS-DB-PROD-01', 'Database Operations', INFRA_FIELDS, 'ASSET'),
  SOFTWARE_LICENSES: buildSchema('SOFTWARE_LICENSES', '05. IT Infrastructure', 'Software License & EOSL Lifecycle Entry', 'Track enterprise entitlements, renewal budget, and end-of-support risk.', 'ASSET', 'MEDIUM', 'Enterprise IT FinOps', 'LIC-ORACLE-CORE', 'IT Asset Management', INFRA_FIELDS, 'ASSET'),
  INFRA_MONITORING: buildSchema('INFRA_MONITORING', '05. IT Infrastructure', 'Infrastructure Capacity & Telemetry Threshold', 'Register compute/storage saturation threshold or availability watch rule.', 'INCIDENT', 'HIGH', 'Core Infrastructure', 'AMQ-CORE-01', 'Infrastructure SRE', INFRA_FIELDS, 'ASSET'),

  // 06. Vulnerability & Patch
  VULNERABILITIES: buildSchema('VULNERABILITIES', '06. Vulnerability & Patch', 'CVE Vulnerability Finding & Remediation Plan', 'Ingest vulnerability with CVSS/KEV enrichment and mandatory rescan SLA.', 'PATCH', 'CRITICAL', 'Core Banking', 'CBS-DB-PROD-01', 'Vulnerability Management', VULN_PATCH_FIELDS, 'VULNERABILITIES'),
  PENTEST_MGMT: buildSchema('PENTEST_MGMT', '06. Vulnerability & Patch', 'Penetration Test Engagement / Finding', 'Schedule CREST/Red-Team test or track exploitation finding to retest closure.', 'PATCH', 'HIGH', 'Digital Banking', 'API-GW-PROD', 'Red Team & AppSec', VULN_PATCH_FIELDS, 'VULNERABILITIES'),
  PATCH: buildSchema('PATCH', '06. Vulnerability & Patch', 'Controlled Production Patch Deployment', '14-stage patch rollout requiring UAT canary pass, CAB approval, and snapshot backup.', 'PATCH', 'HIGH', 'Integration Bus', 'AMQ-CORE-01', 'Patch Administration', VULN_PATCH_FIELDS, 'PATCH'),
  CONFIG_COMPLIANCE: buildSchema('CONFIG_COMPLIANCE', '06. Vulnerability & Patch', 'CIS Configuration Baseline & PKI Renewal', 'Remediate configuration drift or track expiring TLS/SWIFT certificates.', 'PATCH', 'HIGH', 'Cryptography & PKI', 'API-GW-PROD', 'Platform Security', VULN_PATCH_FIELDS, 'PATCH'),
  REMEDIATION_TRACKING: buildSchema('REMEDIATION_TRACKING', '06. Vulnerability & Patch', 'Cross-Team Vulnerability Remediation Action', 'Track overdue CVE remediation milestone linking Asset, Patch RFC, and Risk.', 'PATCH', 'CRITICAL', 'Core Banking', 'CBS-DB-PROD-01', 'IS Security & Infra', VULN_PATCH_FIELDS, 'VULNERABILITIES'),
  EXPOSURE_MGMT: buildSchema('EXPOSURE_MGMT', '06. Vulnerability & Patch', 'External Attack Surface & Email Auth Issue', 'Track external web/API TLS posture or SPF/DKIM/DMARC gap.', 'RISK', 'HIGH', 'Perimeter Defense', 'EXT-SURFACE-EDGE', 'Attack Surface Ops', VULN_PATCH_FIELDS, 'VULNERABILITIES'),

  // 07. Identity & Access
  IDENTITY: buildSchema('IDENTITY', '07. Identity & Access', 'Built-in RBAC Identity & MFA Governance Task', 'Provision, audit, or enforce TOTP MFA across built-in banking roles.', 'TICKET', 'HIGH', 'Identity & IAM', 'BUILT-IN-RBAC', 'IAM Engineering', IAM_FIELDS, IAM_WF),
  ACCESS_GOVERNANCE: buildSchema('ACCESS_GOVERNANCE', '07. Identity & Access', 'Entitlement & Role Access Governance Request', 'Review privileged role permissions with maker-checker enforcement.', 'TICKET', 'HIGH', 'Identity & IAM', 'RBAC-MATRIX', 'Access Governance', IAM_FIELDS, IAM_WF),
  PRIVILEGED_ACCESS: buildSchema('PRIVILEGED_ACCESS', '07. Identity & Access', 'Privileged Access (PAM) Vault Onboarding / Rotation', 'Onboard break-glass or DBA credential into dual-custody rotation & recording.', 'TICKET', 'CRITICAL', 'Privileged Access Vault', 'PAM-VAULT-01', 'IAM / PAM Team', IAM_FIELDS, IAM_WF),
  MFA_MGMT: buildSchema('MFA_MGMT', '07. Identity & Access', 'TOTP MFA Policy & Step-Up Enforcement', 'Configure or verify RFC 6238 TOTP protection on sensitive banking endpoints.', 'TICKET', 'HIGH', 'Identity & IAM', 'MFA-POLICY-ENGINE', 'IS Security Officer', IAM_FIELDS, IAM_WF),
  SOD_MATRIX: buildSchema('SOD_MATRIX', '07. Identity & Access', 'Segregation of Duties (SoD) Rule / Conflict Review', 'Evaluate conflicting roles and enforce server-side maker-checker block.', 'RISK', 'CRITICAL', 'Identity & IAM', 'SOD-RULE-ENGINE', 'Compliance & IAM', IAM_FIELDS, IAM_WF),
  ACCESS_CERTIFICATION: buildSchema('ACCESS_CERTIFICATION', '07. Identity & Access', 'Periodic User Access Recertification Campaign', 'Launch quarterly entitlement review across Core Banking, SWIFT, and RBAC.', 'TICKET', 'HIGH', 'Identity & IAM', 'CERT-Q4-2026', 'System & Biz Owners', IAM_FIELDS, IAM_WF),

  // 08. Business Resilience
  BCP_MGMT: buildSchema('BCP_MGMT', '08. Business Resilience', 'Business Continuity Plan (BCP) Update', 'Register or review critical banking continuity plan and alternate site readiness.', 'RISK', 'HIGH', 'Core Banking', 'BCP-CORE-LEDGER', 'Enterprise Resilience', RESILIENCE_FIELDS, BCP_DR_WF),
  DR_MGMT: buildSchema('DR_MGMT', '08. Business Resilience', 'Disaster Recovery (DR) Runbook & Failover Prep', 'Update Tier-0 DR failover runbook validating RTO/RPO replication lag targets.', 'CHANGE', 'HIGH', 'Core Banking', 'CBS-DB-DR-01', 'Infrastructure & DR Ops', RESILIENCE_FIELDS, BCP_DR_WF),
  BIA_MGMT: buildSchema('BIA_MGMT', '08. Business Resilience', 'Business Impact Analysis (BIA) Assessment', 'Quantify MTD, hourly financial impact, and upstream/downstream CI dependencies.', 'RISK', 'HIGH', 'Treasury & Clearing', 'BIA-SWIFT-03', 'Business Continuity', RESILIENCE_FIELDS, BCP_DR_WF),
  BACKUP_MGMT: buildSchema('BACKUP_MGMT', '08. Business Resilience', 'Immutable Backup & Restore Verification', 'Log air-gapped snapshot integrity check and SHA-256 restore test.', 'PATCH', 'HIGH', 'Storage & Backup', 'SAN-COREDB-01', 'Backup Operations', RESILIENCE_FIELDS, BCP_DR_WF),
  RESILIENCE_TESTING: buildSchema('RESILIENCE_TESTING', '08. Business Resilience', 'DR Failover Drill & Resilience Exercise', 'Schedule and log live failover or tabletop restore drill with achieved RTO.', 'CHANGE', 'HIGH', 'Core Banking', 'DRT-FAILOVER-SUITE', 'Enterprise Resilience', RESILIENCE_FIELDS, BCP_DR_WF, 'RESILIENCE_TEST'),
  SERVICE_AVAILABILITY: buildSchema('SERVICE_AVAILABILITY', '08. Business Resilience', 'Tier-0 Business Service Availability Review', 'Track channel uptime SLA across Core Banking, Mobile, USSD, and SWIFT.', 'INCIDENT', 'HIGH', 'Digital Banking', 'SVC-MOBILE', 'Service Reliability', RESILIENCE_FIELDS, BCP_DR_WF),

  // 09. DevSecOps & Applications
  APP_SECURITY: buildSchema('APP_SECURITY', '09. DevSecOps & Applications', 'Banking Application Security Review', 'Conduct architecture threat modeling and security gate review for Tier-0/1 apps.', 'TICKET', 'HIGH', 'Digital Banking', 'APP-MOBILE-01', 'AppSec Engineering', DEVSECOPS_FIELDS, DEVSECOPS_WF),
  SECURE_SDLC: buildSchema('SECURE_SDLC', '09. DevSecOps & Applications', 'Secure SDLC Release Gate Evaluation', 'Verify mandatory SAST, DAST, SCA, and peer-review gates prior to release.', 'CHANGE', 'HIGH', 'Digital Banking', 'SDLC-PIPELINE-01', 'Release & AppSec', DEVSECOPS_FIELDS, DEVSECOPS_WF),
  CODE_SECURITY: buildSchema('CODE_SECURITY', '09. DevSecOps & Applications', 'SAST / DAST / Container Code Finding', 'Log vulnerable library or OWASP code defect with fix SLA.', 'PATCH', 'CRITICAL', 'Integration Bus', 'APP-CBS-BUS', 'DevSecOps Team', DEVSECOPS_FIELDS, DEVSECOPS_WF),
  API_SECURITY: buildSchema('API_SECURITY', '09. DevSecOps & Applications', 'Banking API Security Policy & OWASP Top 10 Check', 'Register API endpoint mTLS, rate-limiting, PII masking, and WAF rule compliance.', 'TICKET', 'HIGH', 'Digital Banking', 'API-GW-PROD', 'API Security Ops', DEVSECOPS_FIELDS, DEVSECOPS_WF),
  RELEASE_GOVERNANCE: buildSchema('RELEASE_GOVERNANCE', '09. DevSecOps & Applications', 'Production Release Governance Approval', 'Link application artifact tag to CAB change authorization.', 'CHANGE', 'HIGH', 'Digital Banking', 'REL-MOBILE-2026', 'Release Manager', DEVSECOPS_FIELDS, DEVSECOPS_WF),
  CONFIG_BASELINES: buildSchema('CONFIG_BASELINES', '09. DevSecOps & Applications', 'CI/CD & Infrastructure Config Baseline Task', 'Enforce hardened server/DB baseline prior to pipeline promotion.', 'ASSET', 'HIGH', 'Core Infrastructure', 'CFG-CIS-BASELINE', 'Platform Engineering', DEVSECOPS_FIELDS, DEVSECOPS_WF),

  // 10. Vendor & Third Parties
  VENDOR_REGISTER: buildSchema('VENDOR_REGISTER', '10. Vendor & Third Parties', 'Third-Party Vendor Onboarding Entry', 'Register banking supplier with data classification, tier, and contract renewal.', 'ASSET', 'HIGH', 'Third-party Integration', 'VENDOR-REGISTER', 'Vendor Management', VENDOR_FIELDS, VENDOR_WF),
  VENDOR_DUE_DILIGENCE: buildSchema('VENDOR_DUE_DILIGENCE', '10. Vendor & Third Parties', 'Vendor Security Due Diligence Assessment', 'Review ISO 27001, SOC 2 Type II, PCI/SWIFT attestations, and bridge letters.', 'RISK', 'HIGH', 'Third-party Integration', 'VENDOR-DD-QUEUE', 'Third-Party Risk', VENDOR_FIELDS, VENDOR_WF),
  THIRD_PARTY_RISK: buildSchema('THIRD_PARTY_RISK', '10. Vendor & Third Parties', 'Third-Party Residual Risk & Concentration Case', 'Score vendor exposure, threshold exceptions, and 4th-party concentration risk.', 'RISK', 'CRITICAL', 'Third-party Integration', 'TPRM-ENGINE', 'Risk Owner / TPRM', VENDOR_FIELDS, VENDOR_WF),
  CONTRACT_MGMT: buildSchema('CONTRACT_MGMT', '10. Vendor & Third Parties', 'Vendor Contract & Exit Portability Review', 'Track right-to-audit clauses, SLA penalties, and tested exit escrow plan.', 'RISK', 'MEDIUM', 'Procurement & Legal', 'VENDOR-CONTRACTS', 'Vendor Governance', VENDOR_FIELDS, VENDOR_WF),
  VENDOR_SLA: buildSchema('VENDOR_SLA', '10. Vendor & Third Parties', 'Vendor Response-Time SLA Breach Escalation', 'Register contractual latency/uptime SLA breach & dispatch automated escalation.', 'INCIDENT', 'CRITICAL', 'Third-party Integration', 'VENDOR-SLA-MONITOR', 'Service & Vendor Ops', VENDOR_FIELDS, VENDOR_WF),
  EXTERNAL_CONNECTIVITY: buildSchema('EXTERNAL_CONNECTIVITY', '10. Vendor & Third Parties', 'External Partner Connectivity / mTLS Cutover', 'Replace legacy partner TLS/IPsec tunnels with mTLS 1.3 and strict allowlists.', 'CHANGE', 'HIGH', 'Third-party Integration', 'PARTNER-API-01', 'Network Security', VENDOR_FIELDS, VENDOR_WF),

  // 11. Automation & Integration
  WORKFLOW_DESIGNER: buildSchema('WORKFLOW_DESIGNER', '11. Automation & Integration', 'Workflow Stage & Escalation Policy Change', 'Configure approval stages, SLA timers, and maker-checker workflow gates.', 'CHANGE', 'HIGH', 'Governance Platform', 'WF-ENGINE-01', 'Platform Architecture', AUTOMATION_FIELDS, AUTO_KNOW_WF),
  INTEGRATIONS: buildSchema('INTEGRATIONS', '11. Automation & Integration', 'External Connector / Webhook Integration Task', 'Configure SIEM, SMTP, SOAR, or monitoring webhook delivery worker.', 'TICKET', 'HIGH', 'Integration Hub', 'INT-CONNECTOR-BUS', 'Integration Team', AUTOMATION_FIELDS, AUTO_KNOW_WF),
  API_MANAGEMENT: buildSchema('API_MANAGEMENT', '11. Automation & Integration', 'Internal / Partner API Gateway Onboarding', 'Publish API endpoint with OAuth2/mTLS quotas and WAF inspection.', 'CHANGE', 'HIGH', 'Digital Banking', 'API-GW-PROD', 'API Platform Ops', AUTOMATION_FIELDS, AUTO_KNOW_WF),
  NOTIFICATION_CENTER: buildSchema('NOTIFICATION_CENTER', '11. Automation & Integration', 'Escalation Routing & Alert Channel Rule', 'Define automated SMS, Email Relay, SIEM, and in-app escalation targets.', 'TICKET', 'MEDIUM', 'Notification Hub', 'NTF-DISPATCHER', 'Operations Center', AUTOMATION_FIELDS, AUTO_KNOW_WF),
  SOAR_PLAYBOOKS: buildSchema('SOAR_PLAYBOOKS', '11. Automation & Integration', 'SOAR Automated Response Playbook Task', 'Author or validate automated containment & incident-creation rule.', 'CHANGE', 'HIGH', 'Cybersecurity Ops', 'SOAR-PLAYBOOK-ENGINE', 'SOC Automation', AUTOMATION_FIELDS, AUTO_KNOW_WF),
  SCHEDULED_JOBS: buildSchema('SCHEDULED_JOBS', '11. Automation & Integration', 'Scheduled SLA Sweep & Retry Worker Job', 'Register or audit background SLA timer, cert expiry, or connector retry job.', 'TICKET', 'MEDIUM', 'Governance Platform', 'WORKER-SCHEDULER', 'Platform SRE', AUTOMATION_FIELDS, AUTO_KNOW_WF),

  // 12. Knowledge & Administration
  KNOWLEDGE_BASE: buildSchema('KNOWLEDGE_BASE', '12. Knowledge & Administration', 'Knowledge Base / KEDB Article', 'Publish verified banking workaround or architecture knowledge entry.', 'TICKET', 'LOW', 'Governance & Operations', 'KEDB-REPO', 'Platform Engineering', KNOWLEDGE_ADMIN_FIELDS, AUTO_KNOW_WF, 'KNOWLEDGE_KB'),
  SOP_REPOSITORY: buildSchema('SOP_REPOSITORY', '12. Knowledge & Administration', 'Standard Operating Procedure (SOP)', 'Publish controlled banking runbook with mandatory verification checkpoints.', 'TICKET', 'MEDIUM', 'Governance & Operations', 'SOP-REPO', 'IT Operations & Security', KNOWLEDGE_ADMIN_FIELDS, AUTO_KNOW_WF, 'KNOWLEDGE_SOP'),
  REPORTS_ANALYTICS: buildSchema('REPORTS_ANALYTICS', '12. Knowledge & Administration', 'Board / Regulatory Reporting Pack Task', 'Prepare scheduled regulatory compliance or executive KPI report extract.', 'TICKET', 'MEDIUM', 'Executive Reporting', 'BI-ANALYTICS', 'Governance Reporting', KNOWLEDGE_ADMIN_FIELDS, AUTO_KNOW_WF),
  USER_MGMT: buildSchema('USER_MGMT', '12. Knowledge & Administration', 'Built-in RBAC Account Lifecycle Request', 'Track user provisioning, role assignment, suspension, and SoD check.', 'TICKET', 'HIGH', 'Identity & RBAC', 'RBAC-USER-STORE', 'IS Security Director', IAM_FIELDS, IAM_WF),
  SYSTEM_CONFIG: buildSchema('SYSTEM_CONFIG', '12. Knowledge & Administration', 'Platform Security & SLA Configuration Change', 'Modify critical SLA timers, MFA policy, or blackout strictness.', 'CHANGE', 'HIGH', 'Governance Platform', 'SYS-CONFIG', 'System Administration', KNOWLEDGE_ADMIN_FIELDS, AUTO_KNOW_WF),
  AUDIT_TRAIL: buildSchema('AUDIT_TRAIL', '12. Knowledge & Administration', 'Audit Ledger Integrity Verification Task', 'Log scheduled SHA-256 cryptographic chain verification or auditor export.', 'TICKET', 'HIGH', 'Immutable Audit Trail', 'AUDIT-LEDGER-01', 'Internal Audit', COMPLIANCE_FIELDS, 'COMPLIANCE'),
  DEPLOYMENT: buildSchema('DEPLOYMENT', '12. Knowledge & Administration', 'On-Premises Production Ops & Backup Runbook', 'Register bare-metal/VM systemd deployment, TLS proxy, or DB backup action.', 'CHANGE', 'HIGH', 'Production Infrastructure', 'ONPREM-HOST-01', 'Linux SRE Team', INFRA_FIELDS, 'ASSET'),
  ROADMAP: buildSchema('ROADMAP', '12. Knowledge & Administration', '20-Phase Delivery Gate Milestone', 'Record production readiness gate verification or delivery sign-off.', 'CHANGE', 'MEDIUM', 'Governance Program', 'ROADMAP-20-PHASE', 'Program Management', KNOWLEDGE_ADMIN_FIELDS, AUTO_KNOW_WF),
  ENTERPRISE_SUITE: buildSchema('ENTERPRISE_SUITE', '12. Knowledge & Administration', 'Enterprise Suite Cross-Module Action', 'Initiate PKI, exception, vendor risk, or governance suite workflow record.', 'RISK', 'HIGH', 'Enterprise Governance', 'BITSCOM-SUITE', 'Enterprise Security', KNOWLEDGE_ADMIN_FIELDS, AUTO_KNOW_WF),
};

export function getServiceTaskSchema(navKey: string): ServiceTaskSchema {
  return SERVICE_TASK_SCHEMAS[navKey] || SERVICE_TASK_SCHEMAS.HOME;
}

export const ALL_SERVICE_TASK_OPTIONS: Array<{ group: string; items: ServiceTaskSchema[] }> = (() => {
  const byGroup = new Map<string, ServiceTaskSchema[]>();
  Object.values(SERVICE_TASK_SCHEMAS).forEach((s) => {
    const list = byGroup.get(s.domainGroup) || [];
    list.push(s);
    byGroup.set(s.domainGroup, list);
  });
  return Array.from(byGroup.entries()).map(([group, items]) => ({ group, items }));
})();
