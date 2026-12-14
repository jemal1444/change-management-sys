export type ModuleWorkflowKey =
  | 'CHANGE'
  | 'INCIDENT'
  | 'RISK'
  | 'PATCH'
  | 'TICKET'
  | 'ASSET'
  | 'VULNERABILITIES'
  | 'COMPLIANCE'
  | 'PROBLEMS'
  | 'SECURITY_OPS';

export type WorkflowStepDef = {
  step: number;
  code: string;
  label: string;
  ownerRole: string;
  slaHours: number;
  gate?: string;
};

export type ModuleWorkflowSpec = {
  key: ModuleWorkflowKey;
  title: string;
  subtitle: string;
  slaSummary: string;
  steps: WorkflowStepDef[];
};

export const MODULE_WORKFLOWS: Record<ModuleWorkflowKey, ModuleWorkflowSpec> = {
  CHANGE: {
    key: 'CHANGE',
    title: 'Change Management Lifecycle',
    subtitle: '14-stage maker-checker change control with CMDB collision & CAB gating',
    slaSummary: 'Assess 24h · CAB 48h · Emergency 2h · PIR 72h',
    steps: [
      { step: 1, code: '01', label: 'Request Initiation', ownerRole: 'Requester', slaHours: 4 },
      { step: 2, code: '02', label: 'Registration', ownerRole: 'Change Coord', slaHours: 4 },
      { step: 3, code: '03', label: 'Preliminary Review', ownerRole: 'Change Mgr', slaHours: 8 },
      { step: 4, code: '04', label: 'Technical Assess', ownerRole: 'Tech Lead', slaHours: 16 },
      { step: 5, code: '05', label: 'Security & Risk', ownerRole: 'IS Security', slaHours: 24, gate: 'Security Sign-off' },
      { step: 6, code: '06', label: 'Business Impact', ownerRole: 'Business Owner', slaHours: 16 },
      { step: 7, code: '07', label: 'Test Evidence', ownerRole: 'QA / UAT', slaHours: 24, gate: 'UAT Evidence' },
      { step: 8, code: '08', label: 'CAB Authorization', ownerRole: 'CAB Board', slaHours: 48, gate: 'Maker-Checker' },
      { step: 9, code: '09', label: 'Scheduling', ownerRole: 'Release Mgr', slaHours: 12, gate: 'Blackout Check' },
      { step: 10, code: '10', label: 'Pre-Impl Ready', ownerRole: 'Implementer', slaHours: 4, gate: 'Backup Verified' },
      { step: 11, code: '11', label: 'Implementation', ownerRole: 'Ops / SRE', slaHours: 6 },
      { step: 12, code: '12', label: 'Post-Impl Check', ownerRole: 'App Owner', slaHours: 4 },
      { step: 13, code: '13', label: 'Verify / Rollback', ownerRole: 'Change Mgr', slaHours: 12 },
      { step: 14, code: '14', label: 'Closure & PIR', ownerRole: 'Change Mgr', slaHours: 72 },
    ],
  },
  INCIDENT: {
    key: 'INCIDENT',
    title: 'Incident Response Lifecycle',
    subtitle: '14-stage containment, eradication, banking restoration & RCA handoff',
    slaSummary: 'Detect 15m · SEV-1 Contain 60m · Recover 4h · RCA 48h',
    steps: [
      { step: 1, code: '01', label: 'Detection', ownerRole: 'SIEM / SOC', slaHours: 0.25 },
      { step: 2, code: '02', label: 'Registration', ownerRole: 'SOC Tier 1', slaHours: 0.5 },
      { step: 3, code: '03', label: 'Classification', ownerRole: 'SOC Tier 1', slaHours: 0.5 },
      { step: 4, code: '04', label: 'Severity Matrix', ownerRole: 'SOC Lead', slaHours: 1 },
      { step: 5, code: '05', label: 'Initial Triage', ownerRole: 'SOC Tier 2', slaHours: 1 },
      { step: 6, code: '06', label: 'Assignment', ownerRole: 'Incident Cmd', slaHours: 1 },
      { step: 7, code: '07', label: 'Investigation', ownerRole: 'DFIR / SRE', slaHours: 2 },
      { step: 8, code: '08', label: 'Containment', ownerRole: 'SOC / Network', slaHours: 2, gate: 'Isolate Blast' },
      { step: 9, code: '09', label: 'Eradication', ownerRole: 'SecOps', slaHours: 4 },
      { step: 10, code: '10', label: 'Recovery', ownerRole: 'IT Infra', slaHours: 4, gate: 'Service Healthy' },
      { step: 11, code: '11', label: 'Validation', ownerRole: 'App Owner', slaHours: 8 },
      { step: 12, code: '12', label: 'RCA / Problem', ownerRole: 'Problem Mgr', slaHours: 48 },
      { step: 13, code: '13', label: 'Lessons Learned', ownerRole: 'IS Security', slaHours: 72 },
      { step: 14, code: '14', label: 'Closure & Verify', ownerRole: 'Incident Cmd', slaHours: 72 },
    ],
  },
  RISK: {
    key: 'RISK',
    title: 'Enterprise Risk Lifecycle',
    subtitle: '14-stage inherent scoring, treatment planning, acceptance & residual monitoring',
    slaSummary: 'Assess 5d · Critical Treat 15d · Acceptance Review 90d',
    steps: [
      { step: 1, code: '01', label: 'Identification', ownerRole: 'Risk Analyst', slaHours: 24 },
      { step: 2, code: '02', label: 'Registration', ownerRole: 'Risk Office', slaHours: 24 },
      { step: 3, code: '03', label: 'Scope & Context', ownerRole: 'Business Owner', slaHours: 48 },
      { step: 4, code: '04', label: 'Threat & Vuln', ownerRole: 'IS Security', slaHours: 48 },
      { step: 5, code: '05', label: 'Control Assess', ownerRole: 'Control Owner', slaHours: 72 },
      { step: 6, code: '06', label: 'Inherent Score', ownerRole: 'Risk Officer', slaHours: 24, gate: '5×5 Matrix' },
      { step: 7, code: '07', label: 'Prioritization', ownerRole: 'Risk Committee', slaHours: 48 },
      { step: 8, code: '08', label: 'Treatment Choice', ownerRole: 'Risk Owner', slaHours: 48 },
      { step: 9, code: '09', label: 'Action Plan', ownerRole: 'Action Owner', slaHours: 72 },
      { step: 10, code: '10', label: 'Risk Acceptance', ownerRole: 'IS Director', slaHours: 72, gate: 'Executive Sign' },
      { step: 11, code: '11', label: 'Control Impl', ownerRole: 'IT / SecOps', slaHours: 240 },
      { step: 12, code: '12', label: 'Residual Score', ownerRole: 'Risk Officer', slaHours: 48 },
      { step: 13, code: '13', label: 'Monitoring', ownerRole: 'Risk Office', slaHours: 720 },
      { step: 14, code: '14', label: 'Closure / Review', ownerRole: 'Risk Officer', slaHours: 720 },
    ],
  },
  PATCH: {
    key: 'PATCH',
    title: 'Patch Management Lifecycle',
    subtitle: '14-stage advisory ingestion, UAT canary, backup verification & compliance rescan',
    slaSummary: 'Critical 48h · High 7d · Medium 30d · Rescan 24h',
    steps: [
      { step: 1, code: '01', label: 'Advisory Ingest', ownerRole: 'Patch Scanner', slaHours: 4 },
      { step: 2, code: '02', label: 'Cataloging', ownerRole: 'Patch Ops', slaHours: 8 },
      { step: 3, code: '03', label: 'CMDB Scope', ownerRole: 'CMDB Team', slaHours: 12 },
      { step: 4, code: '04', label: 'Severity Score', ownerRole: 'IS Security', slaHours: 12 },
      { step: 5, code: '05', label: 'Dependency Check', ownerRole: 'App Owner', slaHours: 24 },
      { step: 6, code: '06', label: 'Window Plan', ownerRole: 'Release Mgr', slaHours: 24 },
      { step: 7, code: '07', label: 'Pilot / UAT', ownerRole: 'SRE / QA', slaHours: 48, gate: 'Canary Pass' },
      { step: 8, code: '08', label: 'CAB Approval', ownerRole: 'CAB Board', slaHours: 24, gate: 'RFC Linked' },
      { step: 9, code: '09', label: 'Backup Ready', ownerRole: 'Backup Ops', slaHours: 6, gate: 'Snapshot OK' },
      { step: 10, code: '10', label: 'Deployment', ownerRole: 'Server Ops', slaHours: 8 },
      { step: 11, code: '11', label: 'Post-Deploy Check', ownerRole: 'App Owner', slaHours: 6 },
      { step: 12, code: '12', label: 'Rescan Verify', ownerRole: 'Vuln Scanner', slaHours: 24 },
      { step: 13, code: '13', label: 'Exception / Roll', ownerRole: 'IS Security', slaHours: 24 },
      { step: 14, code: '14', label: 'Closure & Report', ownerRole: 'Patch Ops', slaHours: 24 },
    ],
  },
  TICKET: {
    key: 'TICKET',
    title: 'Security Service Request Lifecycle',
    subtitle: '14-stage catalog intake, security review, maker-checker & fulfillment expiry',
    slaSummary: 'Triage 4h · Sec Review 24h · Access Fulfill 48h',
    steps: [
      { step: 1, code: '01', label: 'Service Catalog', ownerRole: 'End User', slaHours: 1 },
      { step: 2, code: '02', label: 'Submission', ownerRole: 'Requester', slaHours: 1 },
      { step: 3, code: '03', label: 'Registration', ownerRole: 'Service Desk', slaHours: 2 },
      { step: 4, code: '04', label: 'SLA Classify', ownerRole: 'Workflow Engine', slaHours: 2 },
      { step: 5, code: '05', label: 'Assessment', ownerRole: 'Sec Analyst', slaHours: 8 },
      { step: 6, code: '06', label: 'Security Review', ownerRole: 'IS Security', slaHours: 16 },
      { step: 7, code: '07', label: 'Owner Approval', ownerRole: 'System Owner', slaHours: 24, gate: 'Owner Sign-off' },
      { step: 8, code: '08', label: 'IS Sec Approval', ownerRole: 'Sec Manager', slaHours: 24 },
      { step: 9, code: '09', label: 'Maker-Checker', ownerRole: 'Auth Approver', slaHours: 12, gate: 'SoD Verified' },
      { step: 10, code: '10', label: 'Team Assigned', ownerRole: 'IAM / NetSec', slaHours: 4 },
      { step: 11, code: '11', label: 'Fulfillment', ownerRole: 'Ops Engineer', slaHours: 24 },
      { step: 12, code: '12', label: 'User Confirm', ownerRole: 'Requester', slaHours: 24 },
      { step: 13, code: '13', label: 'Evidence Log', ownerRole: 'Service Desk', slaHours: 12 },
      { step: 14, code: '14', label: 'Closure & Audit', ownerRole: 'Service Desk', slaHours: 12 },
    ],
  },
  ASSET: {
    key: 'ASSET',
    title: 'Asset & CMDB Lifecycle',
    subtitle: '14-stage CI discovery, dependency mapping, baseline clearance & secure disposal',
    slaSummary: 'Register 24h · Baseline 72h · Owner Verify 90d',
    steps: [
      { step: 1, code: '01', label: 'Discovery / Buy', ownerRole: 'Procurement', slaHours: 24 },
      { step: 2, code: '02', label: 'CI Registration', ownerRole: 'CMDB Admin', slaHours: 24 },
      { step: 3, code: '03', label: 'Classification', ownerRole: 'IT Infra', slaHours: 24 },
      { step: 4, code: '04', label: 'Owner Assign', ownerRole: 'Dept Head', slaHours: 48 },
      { step: 5, code: '05', label: 'Dependency Map', ownerRole: 'Architecture', slaHours: 48 },
      { step: 6, code: '06', label: 'Criticality Tier', ownerRole: 'Business Owner', slaHours: 24, gate: 'Tier-0/1 Tag' },
      { step: 7, code: '07', label: 'Sec Clearance', ownerRole: 'IS Security', slaHours: 72, gate: 'CIS Hardening' },
      { step: 8, code: '08', label: 'Prod Live', ownerRole: 'IT Operations', slaHours: 24 },
      { step: 9, code: '09', label: 'Continuous Mon', ownerRole: 'SOC / SIEM', slaHours: 24 },
      { step: 10, code: '10', label: 'Change/Vuln Link', ownerRole: 'CMDB Sync', slaHours: 24 },
      { step: 11, code: '11', label: 'Periodic Verify', ownerRole: 'Custodian', slaHours: 720 },
      { step: 12, code: '12', label: 'Decomm Approval', ownerRole: 'CAB / Owner', slaHours: 72 },
      { step: 13, code: '13', label: 'Secure Sanitize', ownerRole: 'SecOps', slaHours: 48, gate: 'Data Wipe' },
      { step: 14, code: '14', label: 'Retired Archive', ownerRole: 'CMDB Admin', slaHours: 24 },
    ],
  },
  VULNERABILITIES: {
    key: 'VULNERABILITIES',
    title: 'Vulnerability Management Lifecycle',
    subtitle: '13-stage discovery, CMDB enrichment, KEV prioritization & verified rescan',
    slaSummary: 'Validate 24h · Critical Fix 7d · High 14d · Rescan 24h',
    steps: [
      { step: 1, code: '01', label: 'Scanner Ingest', ownerRole: 'Nessus / Qualys', slaHours: 2 },
      { step: 2, code: '02', label: 'Deduplication', ownerRole: 'Vuln Engine', slaHours: 4 },
      { step: 3, code: '03', label: 'CMDB Mapping', ownerRole: 'CMDB Sync', slaHours: 6 },
      { step: 4, code: '04', label: 'FP Validation', ownerRole: 'Sec Analyst', slaHours: 24 },
      { step: 5, code: '05', label: 'Exposure Score', ownerRole: 'IS Security', slaHours: 12 },
      { step: 6, code: '06', label: 'KEV & Exploit', ownerRole: 'Threat Intel', slaHours: 12 },
      { step: 7, code: '07', label: 'Prioritization', ownerRole: 'Risk Engine', slaHours: 24, gate: 'SLA Timer' },
      { step: 8, code: '08', label: 'Remediate Plan', ownerRole: 'Asset Owner', slaHours: 48 },
      { step: 9, code: '09', label: 'Patch / Config', ownerRole: 'Infra / App', slaHours: 120 },
      { step: 10, code: '10', label: 'CAB Execution', ownerRole: 'CAB Board', slaHours: 48, gate: 'RFC Approved' },
      { step: 11, code: '11', label: 'Rescan Verify', ownerRole: 'Scanner', slaHours: 24, gate: 'Clean Scan' },
      { step: 12, code: '12', label: 'Exception / Risk', ownerRole: 'Risk Officer', slaHours: 48 },
      { step: 13, code: '13', label: 'Closure & Audit', ownerRole: 'IS Security', slaHours: 24 },
    ],
  },
  COMPLIANCE: {
    key: 'COMPLIANCE',
    title: 'Compliance & Audit Lifecycle',
    subtitle: '14-stage control mapping, evidence testing, CAPA remediation & auditor verification',
    slaSummary: 'Evidence 5d · Finding Response 10d · CAPA Verify 30d',
    steps: [
      { step: 1, code: '01', label: 'Framework Reg', ownerRole: 'GRC Lead', slaHours: 24 },
      { step: 2, code: '02', label: 'Control Mapping', ownerRole: 'Compliance', slaHours: 48 },
      { step: 3, code: '03', label: 'Scope & App', ownerRole: 'Business Unit', slaHours: 48 },
      { step: 4, code: '04', label: 'Audit Planning', ownerRole: 'Internal Audit', slaHours: 72 },
      { step: 5, code: '05', label: 'Owner Assign', ownerRole: 'Control Owner', slaHours: 24 },
      { step: 6, code: '06', label: 'Evidence Pull', ownerRole: 'Control Owner', slaHours: 120, gate: 'Evidence Attached' },
      { step: 7, code: '07', label: 'Control Test', ownerRole: 'Auditor', slaHours: 96 },
      { step: 8, code: '08', label: 'Finding Logged', ownerRole: 'Auditor', slaHours: 24 },
      { step: 9, code: '09', label: 'Finding Review', ownerRole: 'IS Manager', slaHours: 48 },
      { step: 10, code: '10', label: 'CAPA Plan', ownerRole: 'Mgmt Owner', slaHours: 120, gate: 'CAPA Approved' },
      { step: 11, code: '11', label: 'Remediation', ownerRole: 'IT / SecOps', slaHours: 480 },
      { step: 12, code: '12', label: 'Fix Evidence', ownerRole: 'Control Owner', slaHours: 72 },
      { step: 13, code: '13', label: 'Retest Verify', ownerRole: 'Internal Audit', slaHours: 72, gate: 'Auditor Sign' },
      { step: 14, code: '14', label: 'Audit Closure', ownerRole: 'Audit Lead', slaHours: 48 },
    ],
  },
  PROBLEMS: {
    key: 'PROBLEMS',
    title: 'Problem & RCA Lifecycle',
    subtitle: '14-stage incident correlation, 5-Whys / Fishbone RCA, KEDB & permanent fix',
    slaSummary: 'Correlate 24h · RCA 5d · KEDB 7d · Permanent Fix 30d',
    steps: [
      { step: 1, code: '01', label: 'Cluster Detect', ownerRole: 'Incident Cmd', slaHours: 12 },
      { step: 2, code: '02', label: 'Registration', ownerRole: 'Problem Mgr', slaHours: 24 },
      { step: 3, code: '03', label: 'Classification', ownerRole: 'Problem Mgr', slaHours: 24 },
      { step: 4, code: '04', label: 'CI Correlation', ownerRole: 'CMDB / SRE', slaHours: 24 },
      { step: 5, code: '05', label: 'Log Collection', ownerRole: 'Ops / SecOps', slaHours: 48 },
      { step: 6, code: '06', label: 'Root Cause RCA', ownerRole: 'Tech Lead', slaHours: 120, gate: '5-Whys / Tree' },
      { step: 7, code: '07', label: 'Known Error', ownerRole: 'KEDB Owner', slaHours: 48, gate: 'Workaround Live' },
      { step: 8, code: '08', label: 'CAPA Plan', ownerRole: 'Problem Mgr', slaHours: 72 },
      { step: 9, code: '09', label: 'RFC Approval', ownerRole: 'CAB Board', slaHours: 48, gate: 'RFC Linked' },
      { step: 10, code: '10', label: 'Permanent Fix', ownerRole: 'Engineering', slaHours: 240 },
      { step: 11, code: '11', label: 'Recurrence Watch', ownerRole: 'SRE / SOC', slaHours: 336 },
      { step: 12, code: '12', label: 'CAPA Verify', ownerRole: 'Problem Mgr', slaHours: 72 },
      { step: 13, code: '13', label: 'Lessons Learned', ownerRole: 'Architecture', slaHours: 72 },
      { step: 14, code: '14', label: 'Problem Closure', ownerRole: 'Problem Mgr', slaHours: 48 },
    ],
  },
  SECURITY_OPS: {
    key: 'SECURITY_OPS',
    title: 'Security Operations Alert Lifecycle',
    subtitle: '13-stage SIEM ingestion, CMDB enrichment, triage, SOAR containment & rule tuning',
    slaSummary: 'Ingest 2m · Triage 15m · Contain 30m · Rule Tune 48h',
    steps: [
      { step: 1, code: '01', label: 'Event Ingest', ownerRole: 'SIEM / LogBus', slaHours: 0.05 },
      { step: 2, code: '02', label: 'Normalize/CMDB', ownerRole: 'Enrichment', slaHours: 0.1 },
      { step: 3, code: '03', label: 'Correlation', ownerRole: 'Detection Eng', slaHours: 0.1 },
      { step: 4, code: '04', label: 'Alert Created', ownerRole: 'SIEM Engine', slaHours: 0.1 },
      { step: 5, code: '05', label: 'Alert Triage', ownerRole: 'SOC Tier 1', slaHours: 0.25 },
      { step: 6, code: '06', label: 'Severity Score', ownerRole: 'SOC Tier 1', slaHours: 0.25 },
      { step: 7, code: '07', label: 'Investigation', ownerRole: 'SOC Tier 2', slaHours: 1 },
      { step: 8, code: '08', label: 'Incident Convert', ownerRole: 'SOC Lead', slaHours: 1, gate: 'INC Linked' },
      { step: 9, code: '09', label: 'Containment', ownerRole: 'SOAR / EDR', slaHours: 0.5, gate: 'Host / Account Isolated' },
      { step: 10, code: '10', label: 'Threat Hunt', ownerRole: 'Threat Hunter', slaHours: 8 },
      { step: 11, code: '11', label: 'Validation', ownerRole: 'SOC Tier 2', slaHours: 4 },
      { step: 12, code: '12', label: 'Rule Tuning', ownerRole: 'Detection Eng', slaHours: 48 },
      { step: 13, code: '13', label: 'Closure & Metrics', ownerRole: 'SOC Lead', slaHours: 24 },
    ],
  },
};

export function inferWorkflowStep(
  domain: ModuleWorkflowKey,
  status: string,
  explicitStep?: number
): number {
  const maxStep = MODULE_WORKFLOWS[domain].steps.length;
  if (typeof explicitStep === 'number' && explicitStep >= 1 && explicitStep <= maxStep) {
    return explicitStep;
  }
  const s = (status || '').toUpperCase();
  if (domain === 'CHANGE') {
    if (s === 'DRAFT') return 1;
    if (s === 'SUBMITTED') return 2;
    if (s === 'INITIAL_REVIEW' || s === 'RETURNED') return 3;
    if (s === 'ASSESSMENT' || s === 'ASSESSMENT_IN_PROGRESS') return 5;
    if (s === 'PENDING_APPROVAL' || s === 'DEFERRED') return 8;
    if (s === 'APPROVED' || s === 'APPROVED_CONDITIONAL') return 9;
    if (s === 'SCHEDULED' || s === 'READINESS_REVIEW' || s === 'READY_FOR_IMPL') return 10;
    if (s === 'IMPLEMENTING' || s === 'IMPLEMENTED') return 11;
    if (s === 'VERIFYING') return 12;
    if (s === 'FAILED' || s === 'REJECTED' || s === 'ROLLED_BACK' || s === 'PIR_PENDING') return 13;
    if (s === 'COMPLETED' || s === 'CLOSED' || s === 'CANCELLED') return 14;
    return 4;
  }
  if (domain === 'INCIDENT') {
    if (s === 'NEW') return 2;
    if (s === 'OPEN') return 5;
    if (s === 'IN_PROGRESS') return 8;
    if (s === 'IN_REVIEW') return 12;
    if (s === 'RESOLVED' || s === 'CLOSED') return 14;
    return 5;
  }
  if (domain === 'RISK') {
    if (s === 'NEW') return 2;
    if (s === 'OPEN') return 6;
    if (s === 'IN_PROGRESS') return 11;
    if (s === 'IN_REVIEW') return 12;
    if (s === 'RESOLVED' || s === 'CLOSED') return 14;
    return 6;
  }
  if (domain === 'PATCH') {
    if (s === 'NEW' || s === 'OPEN') return 4;
    if (s === 'IN_PROGRESS') return 7;
    if (s === 'PENDING_APPROVAL') return 8;
    if (s === 'APPROVED' || s === 'SCHEDULED') return 9;
    if (s === 'RESOLVED' || s === 'CLOSED') return 14;
    return 5;
  }
  if (domain === 'TICKET') {
    if (s === 'NEW') return 3;
    if (s === 'OPEN') return 5;
    if (s === 'PENDING_APPROVAL') return 8;
    if (s === 'IN_PROGRESS') return 11;
    if (s === 'IN_REVIEW') return 12;
    if (s === 'RESOLVED' || s === 'CLOSED') return 14;
    return 5;
  }
  if (domain === 'ASSET') {
    if (s === 'OPERATIONAL') return 9;
    if (s === 'BASELINE') return 7;
    if (s === 'MAINTENANCE') return 10;
    if (s === 'DECOMMISSIONED') return 14;
    return 8;
  }
  if (domain === 'VULNERABILITIES') {
    if (s === 'OPEN') return 7;
    if (s === 'REMEDIATION_IN_PROGRESS') return 9;
    if (s === 'CHANGE_PENDING_CAB') return 10;
    if (s === 'RETESTING') return 11;
    if (s === 'VERIFIED_CLOSED') return 13;
    return 7;
  }
  if (domain === 'COMPLIANCE') {
    if (s === 'OPEN') return 8;
    if (s === 'IN_PROGRESS') return 11;
    if (s === 'VERIFIED') return 14;
    return 8;
  }
  if (domain === 'PROBLEMS') {
    if (s === 'RCA_IN_PROGRESS') return 6;
    if (s === 'KNOWN_ERROR') return 7;
    if (s === 'PERMANENT_FIX_SCHEDULED') return 10;
    if (s === 'CLOSED') return 14;
    return 6;
  }
  // SECURITY_OPS
  if (s === 'UNACKNOWLEDGED') return 5;
  if (s === 'INVESTIGATING') return 7;
  if (s === 'CONTAINED') return 9;
  if (s === 'CLOSED' || s === 'RESOLVED') return 13;
  return 5;
}

export const SLA_ESCALATION_LADDER = [
  { level: 'Level 1', role: 'Assigned Security / Ops Officer', trigger: '75% SLA elapsed', channel: 'Dashboard + Email' },
  { level: 'Level 2', role: 'Team Lead / Duty Shift Lead', trigger: '90% SLA elapsed', channel: 'Dashboard + Teams / SMS' },
  { level: 'Level 3', role: 'IS Security Manager', trigger: '100% SLA breach', channel: 'High-Priority Alert + Ticket' },
  { level: 'Level 4', role: 'Head of IS Security / CISO', trigger: 'Critical breach +4h', channel: 'Executive Escalation' },
  { level: 'Level 5', role: 'Executive Risk Committee', trigger: 'Regulatory / SEV-1 > 8h', channel: 'Board / Crisis Bridge' },
];

export const CROSS_MODULE_SCENARIOS = [
  { trigger: 'New Critical CVE Discovered', chain: ['Vulnerability Mgmt', 'Asset & CMDB', 'Risk Mgmt', 'Patch Mgmt', 'Change Mgmt'] },
  { trigger: 'Critical SIEM Alert Escalated', chain: ['Security Operations', 'Incident Mgmt', 'Asset & CMDB', 'Risk Mgmt'] },
  { trigger: 'Failed Production Change / Patch', chain: ['Change / Patch Mgmt', 'Incident Mgmt', 'Problem & RCA', 'Risk Mgmt'] },
  { trigger: 'Audit Control Finding Logged', chain: ['Compliance & Audit', 'Security Ticketing', 'Risk Mgmt', 'Change Mgmt'] },
  { trigger: 'Firewall / App Clearance Request', chain: ['Security Ticketing', 'Risk Mgmt', 'CAB Approval', 'Compliance'] },
];
