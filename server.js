import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT || process.env.SERVER_PORT || 3000);

const RECORD_TYPES = new Set(['CHANGE', 'RISK', 'INCIDENT', 'PATCH', 'TICKET', 'ASSET']);
const RECORD_STATUSES = [
  'NEW',
  'OPEN',
  'IN_REVIEW',
  'PENDING_APPROVAL',
  'APPROVED',
  'IN_PROGRESS',
  'ON_HOLD',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
];
const CLOSED_STATUSES = new Set(['CLOSED', 'RESOLVED', 'REJECTED']);

const CHANGE_TYPES = new Set([
  'STANDARD',
  'NORMAL',
  'MAJOR',
  'EMERGENCY',
  'SECURITY',
  'INFRASTRUCTURE',
  'APPLICATION',
  'DATABASE',
  'NETWORK',
  'THIRD_PARTY',
  'CORE_BANKING',
  'DIGITAL_BANKING',
]);
const APPROVAL_STAGES = ['SECURITY', 'BUSINESS', 'TECHNICAL', 'CAB'];

const nowIso = (offsetMinutes = 0) =>
  new Date(Date.now() + offsetMinutes * 60_000).toISOString();

let nextRecordId = 17;
const records = [
  {
    id: 1,
    recordKey: 'CHG-2026-00124',
    type: 'CHANGE',
    title: 'CBS Oracle database quarterly patch',
    description: 'Apply Q4 Oracle PSU and verify standby Data Guard synchronization.',
    status: 'PENDING_APPROVAL',
    priority: 'HIGH',
    service: 'Core Banking',
    affectedAsset: 'CBS-DB-PROD-01',
    owner: 'Database Operations',
    requester: 'db-lead@bank.local',
    dueDate: nowIso(60 * 24 * 3),
    createdAt: nowIso(-60 * 18),
    updatedAt: nowIso(-60 * 2),
    version: 1,
  },
  {
    id: 2,
    recordKey: 'INC-2026-00087',
    type: 'INCIDENT',
    title: 'Digital banking API latency spike',
    description: 'Elevated p99 latency observed on mobile banking gateway nodes.',
    status: 'IN_PROGRESS',
    priority: 'CRITICAL',
    service: 'Digital Banking',
    affectedAsset: 'API-GW-PROD',
    owner: 'Digital Operations',
    requester: 'noc@bank.local',
    dueDate: nowIso(60 * 4),
    mttdMinutes: 6,
    mttrMinutes: 38,
    slaTargetMinutes: 60,
    createdAt: nowIso(-60 * 6),
    updatedAt: nowIso(-30),
    version: 2,
  },
  {
    id: 3,
    recordKey: 'RSK-2026-00042',
    type: 'RISK',
    title: 'Legacy TLS protocol on partner endpoint',
    description: 'External clearing partner still negotiates TLS 1.1 fallback.',
    status: 'OPEN',
    priority: 'CRITICAL',
    service: 'Third-party Integration',
    affectedAsset: 'PARTNER-API-01',
    owner: 'IS Security',
    requester: 'sec-arch@bank.local',
    dueDate: nowIso(-60 * 24 * 9),
    likelihood: 4,
    impact: 5,
    treatmentStrategy: 'MITIGATE',
    treatmentProgress: 45,
    createdAt: nowIso(-60 * 24 * 25),
    updatedAt: nowIso(-60 * 12),
    version: 1,
  },
  {
    id: 4,
    recordKey: 'PAT-2026-00019',
    type: 'PATCH',
    title: 'Linux kernel security update',
    description: 'Roll out RHEL kernel security errata across application cluster.',
    status: 'IN_PROGRESS',
    priority: 'MEDIUM',
    service: 'Infrastructure',
    affectedAsset: 'APP-LNX-02',
    owner: 'Server Operations',
    requester: 'infra-sec@bank.local',
    dueDate: nowIso(60 * 24 * 5),
    createdAt: nowIso(-60 * 30),
    updatedAt: nowIso(-60 * 5),
    version: 1,
  },
  {
    id: 5,
    recordKey: 'SEC-2026-00106',
    type: 'TICKET',
    title: 'Review firewall rule for payment partner',
    description: 'Validate least-privilege egress rule for SWIFT/payment gateway integration.',
    status: 'NEW',
    priority: 'MEDIUM',
    service: 'Payment Gateway',
    affectedAsset: 'FGT-DMZ-01',
    owner: 'Network Security',
    requester: 'payments-ops@bank.local',
    dueDate: nowIso(60 * 24 * 2),
    createdAt: nowIso(-60 * 3),
    updatedAt: nowIso(-60 * 3),
    version: 0,
  },
  {
    id: 6,
    recordKey: 'INC-2026-00091',
    type: 'INCIDENT',
    title: 'Credential stuffing burst against retail login',
    description: 'WAF rate-limiter mitigated 42k anomalous auth requests; 3 accounts locked for review.',
    status: 'IN_REVIEW',
    priority: 'HIGH',
    service: 'Digital Banking',
    affectedAsset: 'IAM-IDP-01',
    owner: 'SOC Tier 2',
    requester: 'siem-auto@bank.local',
    dueDate: nowIso(60 * 6),
    mttdMinutes: 4,
    mttrMinutes: 24,
    slaTargetMinutes: 120,
    createdAt: nowIso(-60 * 4),
    updatedAt: nowIso(-20),
    version: 1,
  },
  {
    id: 7,
    recordKey: 'INC-2026-00079',
    type: 'INCIDENT',
    title: 'SWIFT alliance gateway certificate expiry warning',
    description: 'Secondary HSM signing certificate rotated ahead of scheduled window.',
    status: 'RESOLVED',
    priority: 'HIGH',
    service: 'Payment Gateway',
    affectedAsset: 'SWIFT-GW-02',
    owner: 'Payment Security',
    requester: 'soc@bank.local',
    dueDate: nowIso(-60 * 24),
    mttdMinutes: 9,
    mttrMinutes: 52,
    slaTargetMinutes: 120,
    createdAt: nowIso(-60 * 48),
    updatedAt: nowIso(-60 * 26),
    version: 3,
  },
  {
    id: 8,
    recordKey: 'INC-2026-00074',
    type: 'INCIDENT',
    title: 'Unapproved USB storage mount alert on branch teller PC',
    description: 'EDR blocked removable media device and quarantined session token.',
    status: 'CLOSED',
    priority: 'MEDIUM',
    service: 'Branch Operations',
    affectedAsset: 'BR-TELLER-114',
    owner: 'Endpoint Security',
    requester: 'edr-agent@bank.local',
    dueDate: nowIso(-60 * 72),
    mttdMinutes: 2,
    mttrMinutes: 18,
    slaTargetMinutes: 240,
    createdAt: nowIso(-60 * 96),
    updatedAt: nowIso(-60 * 80),
    version: 2,
  },
  {
    id: 9,
    recordKey: 'RSK-2026-00038',
    type: 'RISK',
    title: 'Privileged service accounts without automated vault rotation',
    description: '14 legacy batch service accounts in core banking rely on 90-day manual rotation.',
    status: 'IN_PROGRESS',
    priority: 'CRITICAL',
    service: 'Identity & IAM',
    affectedAsset: 'PAM-VAULT-01',
    owner: 'IAM Engineering',
    requester: 'internal-audit@bank.local',
    dueDate: nowIso(-60 * 24 * 5),
    likelihood: 5,
    impact: 4,
    treatmentStrategy: 'MITIGATE',
    treatmentProgress: 65,
    createdAt: nowIso(-60 * 24 * 30),
    updatedAt: nowIso(-60 * 8),
    version: 2,
  },
  {
    id: 10,
    recordKey: 'RSK-2026-00051',
    type: 'RISK',
    title: 'Single-region DR failover gap for instant transfers',
    description: 'Active-passive replication lag exceeds 15-minute RPO threshold under peak load.',
    status: 'OPEN',
    priority: 'HIGH',
    service: 'Core Banking',
    affectedAsset: 'CBS-DR-SYNC',
    owner: 'Enterprise Architecture',
    requester: 'ops-resilience@bank.local',
    dueDate: nowIso(-60 * 24 * 2),
    likelihood: 3,
    impact: 5,
    treatmentStrategy: 'MITIGATE',
    treatmentProgress: 30,
    createdAt: nowIso(-60 * 24 * 18),
    updatedAt: nowIso(-60 * 24),
    version: 1,
  },
  {
    id: 11,
    recordKey: 'RSK-2026-00056',
    type: 'RISK',
    title: 'Shadow SaaS API token usage in analytics sandbox',
    description: 'Non-production BI connectors storing unmasked test exports.',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    service: 'Data & Analytics',
    affectedAsset: 'BI-SANDBOX-03',
    owner: 'Data Governance',
    requester: 'dlp-team@bank.local',
    dueDate: nowIso(60 * 24 * 10),
    likelihood: 4,
    impact: 3,
    treatmentStrategy: 'MITIGATE',
    treatmentProgress: 75,
    createdAt: nowIso(-60 * 24 * 10),
    updatedAt: nowIso(-60 * 6),
    version: 1,
  },
  {
    id: 12,
    recordKey: 'RSK-2026-00061',
    type: 'RISK',
    title: 'Third-party card processor SOC 2 Type II bridge letter pending',
    description: 'Annual vendor assurance attestation expires next month.',
    status: 'IN_REVIEW',
    priority: 'MEDIUM',
    service: 'Third-party Integration',
    affectedAsset: 'CARD-PROC-EXT',
    owner: 'Vendor Risk',
    requester: 'procurement-sec@bank.local',
    dueDate: nowIso(60 * 24 * 20),
    likelihood: 2,
    impact: 4,
    treatmentStrategy: 'TRANSFER',
    treatmentProgress: 80,
    createdAt: nowIso(-60 * 24 * 7),
    updatedAt: nowIso(-60 * 10),
    version: 0,
  },
  {
    id: 13,
    recordKey: 'RSK-2026-00064',
    type: 'RISK',
    title: 'Deprecated cipher suites on internal admin portal',
    description: 'Low-exposure internal portal pending Nginx cipher policy upgrade.',
    status: 'RESOLVED',
    priority: 'LOW',
    service: 'Infrastructure',
    affectedAsset: 'ADMIN-WEB-04',
    owner: 'Server Operations',
    requester: 'vuln-mgmt@bank.local',
    dueDate: nowIso(60 * 24 * 30),
    likelihood: 2,
    impact: 2,
    treatmentStrategy: 'MITIGATE',
    treatmentProgress: 100,
    createdAt: nowIso(-60 * 24 * 12),
    updatedAt: nowIso(-60 * 2),
    version: 2,
  },
  {
    id: 14,
    recordKey: 'AST-2026-00201',
    type: 'ASSET',
    title: 'Core Banking Primary Oracle RAC Cluster',
    description: 'Tier-0 ledger database cluster hosting retail and corporate accounts.',
    status: 'APPROVED',
    priority: 'CRITICAL',
    service: 'Core Banking',
    affectedAsset: 'CBS-DB-PROD-01',
    owner: 'Database Operations',
    requester: 'cmdb-sync@bank.local',
    dueDate: null,
    createdAt: nowIso(-60 * 24 * 60),
    updatedAt: nowIso(-60 * 24),
    version: 4,
  },
  {
    id: 15,
    recordKey: 'AST-2026-00214',
    type: 'ASSET',
    title: 'API Gateway Production Cluster (EU-West)',
    description: 'Public ingress for mobile banking, Open Banking PSD2, and partner APIs.',
    status: 'APPROVED',
    priority: 'CRITICAL',
    service: 'Digital Banking',
    affectedAsset: 'API-GW-PROD',
    owner: 'Digital Operations',
    requester: 'cmdb-sync@bank.local',
    dueDate: null,
    createdAt: nowIso(-60 * 24 * 50),
    updatedAt: nowIso(-60 * 12),
    version: 2,
  },
  {
    id: 16,
    recordKey: 'PAT-2026-00024',
    type: 'PATCH',
    title: 'OpenSSL 3.x TLS vulnerability remediation',
    description: 'Deploy critical security hotfix across payment gateway reverse proxies.',
    status: 'RESOLVED',
    priority: 'HIGH',
    service: 'Payment Gateway',
    affectedAsset: 'PAY-PROXY-01',
    owner: 'Network Security',
    requester: 'vuln-mgmt@bank.local',
    dueDate: nowIso(-60 * 12),
    createdAt: nowIso(-60 * 72),
    updatedAt: nowIso(-60 * 14),
    version: 2,
  },
];

const initialChangeId = '11111111-1111-4111-8111-111111111111';
const changeCabPendingId = '22222222-2222-4222-8222-222222222222';
const changeScheduled1Id = '33333333-3333-4333-8333-333333333333';
const changeScheduled2Id = '44444444-4444-4444-8444-444444444444';
const changeFailed1Id = '55555555-5555-4555-8555-555555555555';
const changeCompleted1Id = '66666666-6666-4666-8666-666666666666';

const changes = [
  {
    id: initialChangeId,
    changeKey: 'CHG-2026-A1B2C3D4',
    title: 'CBS Oracle database quarterly patch',
    description: 'Apply quarterly security patch set update on primary and DR Oracle RAC nodes.',
    changeType: 'CORE_BANKING',
    status: 'PENDING_APPROVAL',
    priority: 'HIGH',
    businessService: 'Core Banking',
    affectedSystem: 'CBS Oracle Cluster',
    affectedAssets: 'CBS-DB-PROD-01, CBS-DB-DR-01',
    requester: 'db-ops-lead',
    implementer: 'dba-team',
    businessOwner: 'core-banking-head',
    technicalOwner: 'infra-head',
    businessJustification: 'Quarterly regulatory security compliance and vulnerability remediation.',
    implementationPlan: 'Switchover node 1, patch binaries, run datapatch, failback and validate.',
    testPlan: 'Verify GL reconciliation batch and ATM authorization round-trip in UAT.',
    testEvidenceRef: 'EVD-2026-0091',
    rollbackPlan: 'Restore pre-patch ZFS snapshot and revert ORACLE_HOME symlink.',
    backupVerified: true,
    securityImpact: 'Closes 4 high-severity CVEs in DB listener and TLS stack.',
    businessImpact: 'Zero downtime expected via rolling RAC patch; 15-min degraded throughput risk.',
    riskScore: 12,
    plannedStart: nowIso(60 * 36),
    plannedEnd: nowIso(60 * 40),
    actualStart: null,
    actualEnd: null,
    implementationResult: null,
    postReview: null,
    createdAt: nowIso(-60 * 18),
    updatedAt: nowIso(-60 * 2),
  },
  {
    id: changeCabPendingId,
    changeKey: 'CHG-2026-B4E7F912',
    title: 'Enforce TLS 1.3 & mTLS on SWIFT payment gateway',
    description: 'Upgrade partner ingress cipher policy and enforce mutual TLS client certificates.',
    changeType: 'SECURITY',
    status: 'PENDING_APPROVAL',
    priority: 'CRITICAL',
    businessService: 'Payment Gateway',
    affectedSystem: 'SWIFT Alliance Gateway',
    affectedAssets: 'SWIFT-GW-01, FGT-DMZ-01',
    requester: 'netsec-lead',
    implementer: 'payments-infra',
    businessOwner: 'treasury-ops',
    technicalOwner: 'ciso-office',
    businessJustification: 'Eliminate legacy TLS 1.1 fallback identified in RSK-2026-00042.',
    implementationPlan: 'Stage mTLS profile on standby gateway, cutover DNS VIP, verify clearing test.',
    testPlan: 'End-to-end ISO 20022 test message exchange with clearing sandbox.',
    testEvidenceRef: 'EVD-2026-0118',
    rollbackPlan: 'Revert ingress SSL policy profile on FGT-DMZ-01 within 3 minutes.',
    backupVerified: true,
    securityImpact: 'Closes high-risk transport downgrade exposure.',
    businessImpact: 'Requires partner certificate validation during cutover.',
    riskScore: 14,
    plannedStart: nowIso(60 * 60),
    plannedEnd: nowIso(60 * 63),
    actualStart: null,
    actualEnd: null,
    implementationResult: null,
    postReview: null,
    createdAt: nowIso(-60 * 26),
    updatedAt: nowIso(-60 * 1),
  },
  {
    id: changeScheduled1Id,
    changeKey: 'CHG-2026-C8D1024A',
    title: 'Digital banking Kubernetes ingress autoscaler tuning',
    description: 'Increase API gateway pod burst ceiling and tune connection pool timeouts.',
    changeType: 'DIGITAL_BANKING',
    status: 'SCHEDULED',
    priority: 'HIGH',
    businessService: 'Digital Banking',
    affectedSystem: 'Mobile & Web API Gateway',
    affectedAssets: 'API-GW-PROD, K8S-INGRESS-01',
    requester: 'sre-lead',
    implementer: 'platform-eng',
    businessOwner: 'digital-channels',
    technicalOwner: 'cloud-ops',
    businessJustification: 'Prevent peak salary-day p99 latency spikes.',
    implementationPlan: 'Roll out updated HPA and Envoy upstream timeout config via GitOps.',
    testPlan: 'Load test 8,500 RPS in staging with synthetic payment traffic.',
    testEvidenceRef: 'EVD-2026-0122',
    rollbackPlan: 'ArgoCD instant rollback to release v4.18.2.',
    backupVerified: true,
    securityImpact: 'No new external exposure; preserves WAF rate limits.',
    businessImpact: 'Improves mobile app login & transfer latency under peak load.',
    riskScore: 6,
    plannedStart: nowIso(60 * 18),
    plannedEnd: nowIso(60 * 20),
    actualStart: null,
    actualEnd: null,
    implementationResult: null,
    postReview: null,
    createdAt: nowIso(-60 * 72),
    updatedAt: nowIso(-60 * 4),
  },
  {
    id: changeScheduled2Id,
    changeKey: 'CHG-2026-D9F3187C',
    title: 'PAM Vault automated rotation onboarding for batch accounts',
    description: 'Onboard 14 core banking service accounts into CyberArk automated password rotation.',
    changeType: 'INFRASTRUCTURE',
    status: 'SCHEDULED',
    priority: 'MEDIUM',
    businessService: 'Identity & IAM',
    affectedSystem: 'Enterprise PAM Vault',
    affectedAssets: 'PAM-VAULT-01, CBS-BATCH-01',
    requester: 'iam-engineer',
    implementer: 'iam-ops',
    businessOwner: 'it-risk-owner',
    technicalOwner: 'iam-lead',
    businessJustification: 'Remediate overdue privileged access risk RSK-2026-00038.',
    implementationPlan: 'Enable Dual-Account rotation on non-critical batch jobs first, then EOD jobs.',
    testPlan: 'Verify automated credential check-out before EOD settlement batch.',
    testEvidenceRef: 'EVD-2026-0129',
    rollbackPlan: 'Switch service account credential provider back to static sealed secret.',
    backupVerified: true,
    securityImpact: 'Eliminates static long-lived privileged credentials.',
    businessImpact: 'Low risk; scheduled outside EOD settlement window.',
    riskScore: 8,
    plannedStart: nowIso(60 * 72),
    plannedEnd: nowIso(60 * 75),
    actualStart: null,
    actualEnd: null,
    implementationResult: null,
    postReview: null,
    createdAt: nowIso(-60 * 96),
    updatedAt: nowIso(-60 * 6),
    version: 1,
  },
  {
    id: changeFailed1Id,
    changeKey: 'CHG-2026-E2A94011',
    title: 'Core ATM switch firmware hotfix v7.4',
    description: 'Upgrade HSM message-format handler on primary ATM switch.',
    changeType: 'CORE_BANKING',
    status: 'FAILED',
    priority: 'CRITICAL',
    businessService: 'Card & ATM Switching',
    affectedSystem: 'ATM Switch Primary',
    affectedAssets: 'ATM-SW-PROD-01',
    requester: 'card-ops-lead',
    implementer: 'switch-vendor-eng',
    businessOwner: 'retail-cards',
    technicalOwner: 'payments-head',
    businessJustification: 'Address ISO 8583 EMV TLV parsing edge case.',
    implementationPlan: 'Pause node B, apply firmware, resume and validate PIN verification.',
    testPlan: 'Test ATM withdrawal & balance inquiry on test terminal.',
    testEvidenceRef: 'EVD-2026-0084',
    rollbackPlan: 'Failover to node A and reflash firmware v7.3.9.',
    backupVerified: true,
    securityImpact: 'HSM key slot integrity unaffected.',
    businessImpact: '4-minute degraded ATM response before automated rollback.',
    riskScore: 16,
    plannedStart: nowIso(-60 * 40),
    plannedEnd: nowIso(-60 * 38),
    actualStart: nowIso(-60 * 40),
    actualEnd: nowIso(-60 * 39),
    implementationResult: 'ROLLED BACK: Node B failed HSM PIN-block checksum validation; automated failover to Node A restored service in 4 min.',
    postReview: 'Vendor hotfix v7.4.1 requested; RCA logged and test harness updated.',
    createdAt: nowIso(-60 * 120),
    updatedAt: nowIso(-60 * 38),
  },
  {
    id: changeCompleted1Id,
    changeKey: 'CHG-2026-F7C2048E',
    title: 'OpenSSL 3.x security hotfix on payment reverse proxies',
    description: 'Patch CVE-2026-1192 across external payment proxy fleet.',
    changeType: 'SECURITY',
    status: 'COMPLETED',
    priority: 'HIGH',
    businessService: 'Payment Gateway',
    affectedSystem: 'Payment Edge Proxies',
    affectedAssets: 'PAY-PROXY-01, PAY-PROXY-02',
    requester: 'vuln-mgmt',
    implementer: 'netsec-ops',
    businessOwner: 'payments-head',
    technicalOwner: 'netsec-lead',
    businessJustification: 'Remediate high-severity TLS library advisory within 48h SLA.',
    implementationPlan: 'Rolling drain and package upgrade across proxy pair.',
    testPlan: 'TLS handshake & payment webhook verification.',
    testEvidenceRef: 'EVD-2026-0102',
    rollbackPlan: 'Revert VM snapshot.',
    backupVerified: true,
    securityImpact: 'Fully mitigates CVE-2026-1192.',
    businessImpact: 'Zero customer impact during rolling upgrade.',
    riskScore: 5,
    plannedStart: nowIso(-60 * 16),
    plannedEnd: nowIso(-60 * 14),
    actualStart: nowIso(-60 * 16),
    actualEnd: nowIso(-60 * 15),
    implementationResult: 'SUCCESS: Both edge nodes patched and verified against Qualys scan.',
    postReview: 'Completed within maintenance window with zero errors.',
    createdAt: nowIso(-60 * 72),
    updatedAt: nowIso(-60 * 14),
  },
];

const changeApprovals = new Map([
  [
    initialChangeId,
    [
      {
        id: crypto.randomUUID(),
        stage: 'SECURITY',
        approver: 'is-sec-reviewer',
        decision: 'APPROVE',
        comments: 'Oracle PSU CVE coverage and Data Guard rollback verified.',
        decidedAt: nowIso(-60 * 8),
      },
      {
        id: crypto.randomUUID(),
        stage: 'BUSINESS',
        approver: 'core-banking-head',
        decision: 'APPROVE',
        comments: 'Window avoids end-of-day batch.',
        decidedAt: nowIso(-60 * 6),
      },
      {
        id: crypto.randomUUID(),
        stage: 'TECHNICAL',
        approver: 'infra-head',
        decision: 'APPROVE',
        comments: 'UAT GL reconciliation test evidence validated.',
        decidedAt: nowIso(-60 * 3),
      },
    ],
  ],
  [
    changeCabPendingId,
    [
      {
        id: crypto.randomUUID(),
        stage: 'SECURITY',
        approver: 'ciso-office',
        decision: 'APPROVE',
        comments: 'mTLS enforcement meets SWIFT CSP 2026 mandate.',
        decidedAt: nowIso(-60 * 5),
      },
      {
        id: crypto.randomUUID(),
        stage: 'BUSINESS',
        approver: 'treasury-ops',
        decision: 'APPROVE',
        comments: 'Partner cutover confirmed for Saturday window.',
        decidedAt: nowIso(-60 * 4),
      },
      {
        id: crypto.randomUUID(),
        stage: 'TECHNICAL',
        approver: 'netsec-lead',
        decision: 'APPROVE',
        comments: 'Sandbox ISO 20022 mTLS test passed.',
        decidedAt: nowIso(-60 * 2),
      },
    ],
  ],
  [changeScheduled1Id, []],
  [changeScheduled2Id, []],
  [changeFailed1Id, []],
  [changeCompleted1Id, []],
]);

const changeAudits = new Map([
  [
    initialChangeId,
    [
      {
        id: crypto.randomUUID(),
        changeId: initialChangeId,
        actor: 'db-ops-lead',
        action: 'CREATE',
        details: 'Change request created',
        occurredAt: nowIso(-60 * 18),
      },
      {
        id: crypto.randomUUID(),
        changeId: initialChangeId,
        actor: 'db-ops-lead',
        action: 'SUBMIT',
        details: 'Submitted for impact and security assessment',
        occurredAt: nowIso(-60 * 12),
      },
      {
        id: crypto.randomUUID(),
        changeId: initialChangeId,
        actor: 'risk-assessor',
        action: 'ASSESS',
        details: 'Risk score=12; assessment completed',
        occurredAt: nowIso(-60 * 9),
      },
      {
        id: crypto.randomUUID(),
        changeId: initialChangeId,
        actor: 'infra-head',
        action: 'APPROVAL_APPROVE',
        details: 'TECHNICAL: UAT GL reconciliation test evidence validated.',
        occurredAt: nowIso(-60 * 3),
      },
    ],
  ],
]);

const socAlerts = [
  {
    id: 'ALT-9041',
    rule: 'Impossible Travel + Privileged Token Use',
    source: 'SIEM / Entra ID',
    severity: 'CRITICAL',
    asset: 'PAM-VAULT-01',
    service: 'Identity & IAM',
    status: 'UNACKNOWLEDGED',
    mttdMinutes: 3,
    detectedAt: nowIso(-18),
  },
  {
    id: 'ALT-9038',
    rule: 'Anomalous Core DB Schema Enumeration',
    source: 'DB Activity Monitor',
    severity: 'CRITICAL',
    asset: 'CBS-DB-PROD-01',
    service: 'Core Banking',
    status: 'INVESTIGATING',
    mttdMinutes: 5,
    detectedAt: nowIso(-47),
  },
  {
    id: 'ALT-9034',
    rule: 'Credential Stuffing Burst (>40k req/10m)',
    source: 'Cloud WAF',
    severity: 'HIGH',
    asset: 'API-GW-PROD',
    service: 'Digital Banking',
    status: 'CONTAINED',
    mttdMinutes: 4,
    detectedAt: nowIso(-140),
  },
  {
    id: 'ALT-9029',
    rule: 'Unsigned PowerShell Execution Blocked',
    source: 'EDR Sensor',
    severity: 'HIGH',
    asset: 'TREASURY-WS-09',
    service: 'Treasury Operations',
    status: 'INVESTIGATING',
    mttdMinutes: 2,
    detectedAt: nowIso(-210),
  },
  {
    id: 'ALT-9021',
    rule: 'DLP Policy Trigger: Unmasked PAN Pattern in Staging',
    source: 'Enterprise DLP',
    severity: 'MEDIUM',
    asset: 'BI-SANDBOX-03',
    service: 'Data & Analytics',
    status: 'UNACKNOWLEDGED',
    mttdMinutes: 11,
    detectedAt: nowIso(-320),
  },
  {
    id: 'ALT-9015',
    rule: 'Expired Partner Client Certificate Handshake',
    source: 'Network IDS',
    severity: 'LOW',
    asset: 'PARTNER-API-01',
    service: 'Third-party Integration',
    status: 'CONTAINED',
    mttdMinutes: 8,
    detectedAt: nowIso(-510),
  },
];

const complianceFrameworks = [
  {
    id: 'PCI_DSS',
    name: 'PCI-DSS v4.0',
    scope: 'Card & Payment Gateway',
    passedControls: 248,
    totalControls: 264,
    nextAudit: '2026-12-18',
    status: 'COMPLIANT',
  },
  {
    id: 'ISO_27001',
    name: 'ISO/IEC 27001:2022',
    scope: 'Enterprise ISMS',
    passedControls: 86,
    totalControls: 93,
    nextAudit: '2027-01-22',
    status: 'COMPLIANT',
  },
  {
    id: 'SWIFT_CSP',
    name: 'SWIFT CSP 2026',
    scope: 'Cross-Border Payments',
    passedControls: 29,
    totalControls: 32,
    nextAudit: '2026-12-09',
    status: 'REVIEW_DUE',
  },
  {
    id: 'NIST_CSF',
    name: 'NIST CSF 2.0',
    scope: 'Cyber Resilience Baseline',
    passedControls: 91,
    totalControls: 108,
    nextAudit: '2027-02-10',
    status: 'AT_RISK',
  },
  {
    id: 'BASEL_OR',
    name: 'Basel Operational Resilience',
    scope: 'Core Banking Critical Ops',
    passedControls: 41,
    totalControls: 46,
    nextAudit: '2027-03-04',
    status: 'COMPLIANT',
  },
];

function actorFrom(req, fallback) {
  const header = req.get('X-Actor');
  if (header && header.trim()) return header.trim();
  if (fallback && String(fallback).trim()) return String(fallback).trim();
  return 'dev-user';
}

function addAudit(changeId, actor, action, details) {
  const list = changeAudits.get(changeId) || [];
  list.push({
    id: crypto.randomUUID(),
    changeId,
    actor,
    action,
    details,
    occurredAt: nowIso(),
  });
  changeAudits.set(changeId, list);
}

// Health endpoints
app.get('/actuator/health', (_req, res) => {
  res.json({ status: 'UP' });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'UP' });
});

// Dashboard summary
app.get('/api/v1/dashboard/summary', (_req, res) => {
  const byType = {};
  for (const t of RECORD_TYPES) {
    byType[t] = records.filter((r) => r.type === t).length;
  }
  const byStatus = {};
  for (const s of RECORD_STATUSES) {
    byStatus[s] = records.filter((r) => r.status === s).length;
  }
  const open = records.filter((r) => !CLOSED_STATUSES.has(r.status)).length;
  const critical = records.filter(
    (r) => String(r.priority || '').toUpperCase() === 'CRITICAL'
  ).length;
  res.json({
    total: records.length,
    open,
    critical,
    byType,
    byStatus,
  });
});

function buildCategoryDashboards() {
  const now = Date.now();
  const riskRecords = records.filter((r) => r.type === 'RISK');
  const incidentRecords = records.filter((r) => r.type === 'INCIDENT');

  // Compliance calculations
  const totalControls = complianceFrameworks.reduce((acc, f) => acc + f.totalControls, 0);
  const passedControls = complianceFrameworks.reduce((acc, f) => acc + f.passedControls, 0);
  const compliancePct = totalControls ? Math.round((passedControls / totalControls) * 100) : 0;

  // Risk metrics + 5x5 matrix
  const activeRisks = riskRecords.filter((r) => !CLOSED_STATUSES.has(r.status));
  const majorRisks = activeRisks.filter((r) => ['CRITICAL', 'HIGH'].includes(String(r.priority).toUpperCase()));
  const overdueRisks = activeRisks
    .filter((r) => r.dueDate && new Date(r.dueDate).getTime() < now)
    .map((r) => ({
      ...r,
      daysOverdue: Math.max(1, Math.ceil((now - new Date(r.dueDate).getTime()) / 86_400_000)),
    }));
  const avgTreatmentProgress = riskRecords.length
    ? Math.round(
        riskRecords.reduce((acc, r) => acc + (Number.isFinite(r.treatmentProgress) ? r.treatmentProgress : CLOSED_STATUSES.has(r.status) ? 100 : 40), 0) /
          riskRecords.length
      )
    : 0;

  // 5x5 risk heatmap (likelihood 5 down to 1, impact 1 to 5)
  const heatmap = [];
  for (let l = 5; l >= 1; l--) {
    for (let im = 1; im <= 5; im++) {
      const matching = activeRisks.filter((r) => {
        const rl = r.likelihood ?? (r.priority === 'CRITICAL' ? 4 : r.priority === 'HIGH' ? 4 : r.priority === 'MEDIUM' ? 3 : 2);
        const ri = r.impact ?? (r.priority === 'CRITICAL' ? 5 : r.priority === 'HIGH' ? 4 : r.priority === 'MEDIUM' ? 3 : 2);
        return rl === l && ri === im;
      });
      const score = l * im;
      const band = score >= 15 ? 'CRITICAL' : score >= 9 ? 'HIGH' : score >= 5 ? 'MEDIUM' : 'LOW';
      heatmap.push({
        likelihood: l,
        impact: im,
        score,
        band,
        count: matching.length,
        riskKeys: matching.map((x) => x.recordKey),
      });
    }
  }

  // Treatment progress grouped by strategy
  const strategies = ['MITIGATE', 'TRANSFER', 'ACCEPT', 'AVOID'];
  const treatmentByStrategy = strategies.map((strategy) => {
    const items = riskRecords.filter((r) => (r.treatmentStrategy || 'MITIGATE') === strategy);
    const avg = items.length
      ? Math.round(items.reduce((a, r) => a + (r.treatmentProgress ?? 40), 0) / items.length)
      : 0;
    return { strategy, count: items.length, progressPct: avg };
  });

  // SOC metrics
  const activeIncidents = incidentRecords.filter((r) => !CLOSED_STATUSES.has(r.status));
  const openAlerts = socAlerts.filter((a) => a.status !== 'CONTAINED' && a.status !== 'DISMISSED');
  const criticalHighIncidents = activeIncidents.filter((r) => ['CRITICAL', 'HIGH'].includes(r.priority));
  const mttdAvg = socAlerts.length
    ? Math.round(socAlerts.reduce((a, x) => a + (x.mttdMinutes || 6), 0) / socAlerts.length)
    : 0;
  const incidentsWithMttr = incidentRecords.filter((i) => Number.isFinite(i.mttrMinutes));
  const mttrAvg = incidentsWithMttr.length
    ? Math.round(incidentsWithMttr.reduce((a, x) => a + x.mttrMinutes, 0) / incidentsWithMttr.length)
    : 34;
  const slaMetCount = incidentRecords.filter(
    (i) => (i.mttrMinutes ?? 40) <= (i.slaTargetMinutes ?? 120)
  ).length;
  const slaCompliancePct = incidentRecords.length
    ? Math.round((slaMetCount / incidentRecords.length) * 100)
    : 100;

  const severityBreakdown = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((sev) => ({
    severity: sev,
    alerts: socAlerts.filter((a) => a.severity === sev).length,
    incidents: incidentRecords.filter((i) => i.priority === sev).length,
  }));

  // Change metrics
  const cabQueue = changes
    .filter((c) => c.status === 'PENDING_APPROVAL')
    .map((c) => {
      const approvals = changeApprovals.get(c.id) || [];
      const approvedStages = approvals.filter((a) => a.decision === 'APPROVE').map((a) => a.stage);
      const nextStage = APPROVAL_STAGES.find((s) => !approvedStages.includes(s)) || 'CAB';
      return { ...c, approvals, nextStage };
    });
  const upcomingChanges = changes
    .filter((c) => ['SCHEDULED', 'APPROVED'].includes(c.status))
    .sort((a, b) => new Date(a.plannedStart || 0).getTime() - new Date(b.plannedStart || 0).getTime());
  const failedChanges = changes.filter((c) => c.status === 'FAILED');
  const completedChanges = changes.filter((c) => c.status === 'COMPLETED');
  const finishedTotal = failedChanges.length + completedChanges.length;
  const changeSuccessRate = finishedTotal
    ? Math.round((completedChanges.length / finishedTotal) * 100)
    : 100;

  // Executive posture score
  const postureScore = Math.max(
    45,
    Math.min(
      98,
      Math.round(
        compliancePct * 0.55 +
          (100 - Math.min(40, majorRisks.length * 6 + criticalHighIncidents.length * 8)) * 0.45
      )
    )
  );

  return {
    executive: {
      postureScore,
      compliancePct,
      passedControls,
      totalControls,
      majorRisksCount: majorRisks.length,
      activeIncidentsCount: activeIncidents.length,
      criticalIncidentsCount: criticalHighIncidents.length,
      frameworks: complianceFrameworks.map((f) => ({
        ...f,
        readinessPct: Math.round((f.passedControls / f.totalControls) * 100),
      })),
      majorRisks: majorRisks.slice(0, 6),
      priorityIncidents: activeIncidents.slice(0, 6),
      postureTrend: [
        { month: 'Jun', posture: 76, compliance: 82, openRisks: 11 },
        { month: 'Jul', posture: 78, compliance: 85, openRisks: 10 },
        { month: 'Aug', posture: 80, compliance: 87, openRisks: 9 },
        { month: 'Sep', posture: 79, compliance: 88, openRisks: 8 },
        { month: 'Oct', posture: 83, compliance: 90, openRisks: 7 },
        { month: 'Nov', posture: postureScore, compliance: compliancePct, openRisks: activeRisks.length },
      ],
    },
    soc: {
      openAlertsCount: openAlerts.length,
      totalAlertsCount: socAlerts.length,
      activeIncidentsCount: activeIncidents.length,
      criticalHighIncidentsCount: criticalHighIncidents.length,
      mttdMinutes: mttdAvg,
      mttrMinutes: mttrAvg,
      slaCompliancePct,
      severityBreakdown,
      responseTrend: [
        { day: 'Mon', critical: 1, high: 2, medium: 4, mttr: 41 },
        { day: 'Tue', critical: 0, high: 3, medium: 5, mttr: 36 },
        { day: 'Wed', critical: 2, high: 1, medium: 3, mttr: 48 },
        { day: 'Thu', critical: 1, high: 2, medium: 4, mttr: 33 },
        { day: 'Fri', critical: 0, high: 2, medium: 3, mttr: 29 },
        { day: 'Sat', critical: 1, high: 1, medium: 2, mttr: 31 },
        { day: 'Sun', critical: criticalHighIncidents.length, high: openAlerts.filter((a) => a.severity === 'HIGH').length, medium: 2, mttr: mttrAvg },
      ],
      alerts: socAlerts,
      incidents: incidentRecords,
    },
    change: {
      cabPendingCount: cabQueue.length,
      upcomingCount: upcomingChanges.length,
      failedCount: failedChanges.length,
      changeSuccessRate,
      cabQueue,
      upcomingChanges,
      failedChanges,
    },
    risk: {
      totalActiveRisks: activeRisks.length,
      criticalHighCount: majorRisks.length,
      overdueCount: overdueRisks.length,
      avgTreatmentProgress,
      heatmap,
      treatmentByStrategy,
      overdueRisks,
      risks: riskRecords.map((r) => ({
        ...r,
        likelihood: r.likelihood ?? (r.priority === 'CRITICAL' ? 4 : r.priority === 'HIGH' ? 4 : r.priority === 'MEDIUM' ? 3 : 2),
        impact: r.impact ?? (r.priority === 'CRITICAL' ? 5 : r.priority === 'HIGH' ? 4 : r.priority === 'MEDIUM' ? 3 : 2),
        treatmentStrategy: r.treatmentStrategy || 'MITIGATE',
        treatmentProgress: r.treatmentProgress ?? (CLOSED_STATUSES.has(r.status) ? 100 : 40),
        isOverdue: Boolean(r.dueDate && !CLOSED_STATUSES.has(r.status) && new Date(r.dueDate).getTime() < now),
        daysOverdue: r.dueDate && !CLOSED_STATUSES.has(r.status) && new Date(r.dueDate).getTime() < now
          ? Math.max(1, Math.ceil((now - new Date(r.dueDate).getTime()) / 86_400_000))
          : 0,
      })),
    },
  };
}

app.get('/api/v1/dashboards/categories', (_req, res) => {
  res.json(buildCategoryDashboards());
});

app.post('/api/v1/soc/alerts/:id/action', (req, res) => {
  const alert = socAlerts.find((a) => a.id === req.params.id);
  if (!alert) return res.status(404).json({ error: 'Alert not found' });
  const action = String(req.body?.action || '').toUpperCase();
  if (action === 'ACKNOWLEDGE') {
    alert.status = 'INVESTIGATING';
  } else if (action === 'CONTAIN') {
    alert.status = 'CONTAINED';
  } else if (action === 'ESCALATE') {
    alert.status = 'INVESTIGATING';
    const existing = records.find((r) => r.type === 'INCIDENT' && r.title.includes(alert.rule));
    if (!existing) {
      const id = nextRecordId++;
      const createdAt = nowIso();
      records.unshift({
        id,
        recordKey: `INC-2026-${String(id).padStart(5, '0')}`,
        type: 'INCIDENT',
        title: `Escalated alert: ${alert.rule}`,
        description: `Escalated from SOC alert ${alert.id} (${alert.source}) on ${alert.asset}.`,
        status: 'IN_PROGRESS',
        priority: alert.severity,
        service: alert.service,
        affectedAsset: alert.asset,
        owner: 'SOC Tier 2',
        requester: 'soc-analyst@bank.local',
        dueDate: nowIso(60 * 4),
        mttdMinutes: alert.mttdMinutes,
        mttrMinutes: 15,
        slaTargetMinutes: alert.severity === 'CRITICAL' ? 60 : 120,
        createdAt,
        updatedAt: createdAt,
        version: 0,
      });
    }
  } else {
    return res.status(400).json({ error: 'Unsupported SOC alert action' });
  }
  res.json(alert);
});

app.post('/api/v1/risks/:id/treatment', (req, res) => {
  const id = Number(req.params.id);
  const risk = records.find((r) => r.id === id && r.type === 'RISK');
  if (!risk) return res.status(404).json({ error: 'Risk record not found' });
  const progress = Math.max(0, Math.min(100, Number(req.body?.progress ?? risk.treatmentProgress ?? 0)));
  risk.treatmentProgress = progress;
  if (progress >= 100) {
    risk.status = 'RESOLVED';
  } else if (risk.status === 'OPEN' || risk.status === 'NEW') {
    risk.status = 'IN_PROGRESS';
  }
  risk.updatedAt = nowIso();
  risk.version = (risk.version || 0) + 1;
  res.json(risk);
});

// Work records endpoints
app.get('/api/v1/records', (req, res) => {
  const type = req.query.type ? String(req.query.type).toUpperCase() : null;
  const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';
  const page = Math.max(0, Number.parseInt(String(req.query.page ?? '0'), 10) || 0);
  const size = Number.parseInt(String(req.query.size ?? '20'), 10) || 20;
  if (size < 1 || size > 100) {
    return res.status(400).json({ error: 'size must be between 1 and 100' });
  }
  const sortParam = String(req.query.sort ?? 'createdAt,desc');
  const [sortField = 'createdAt', sortDir = 'desc'] = sortParam.split(',');

  let list = records.slice();
  if (type) {
    if (!RECORD_TYPES.has(type)) {
      return res.status(400).json({ error: `Unsupported record type: ${type}` });
    }
    list = list.filter((r) => r.type === type);
  }
  if (search) {
    list = list.filter((r) =>
      [r.title, r.recordKey, r.service, r.affectedAsset]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(search))
    );
  }

  const asc = sortDir.toLowerCase() === 'asc';
  list.sort((a, b) => {
    const av = a[sortField] ?? '';
    const bv = b[sortField] ?? '';
    if (av < bv) return asc ? -1 : 1;
    if (av > bv) return asc ? 1 : -1;
    return 0;
  });

  const start = page * size;
  const content = list.slice(start, start + size);
  const totalElements = list.length;
  const totalPages = Math.max(1, Math.ceil(totalElements / size));
  res.json({ content, totalElements, totalPages, number: page, size });
});

app.post('/api/v1/records', (req, res) => {
  const body = req.body || {};
  const type = String(body.type || '').toUpperCase();
  const title = String(body.title || '').trim();
  if (!RECORD_TYPES.has(type) || !title) {
    return res.status(400).json({ error: 'Valid type and non-blank title are required.' });
  }
  const id = nextRecordId++;
  const status =
    body.status && RECORD_STATUSES.includes(String(body.status).toUpperCase())
      ? String(body.status).toUpperCase()
      : 'NEW';
  const priority = body.priority ? String(body.priority).toUpperCase() : 'MEDIUM';
  const prefix = type === 'TICKET' ? 'SEC' : type.slice(0, 3);
  const recordKey = `${prefix}-${new Date().getUTCFullYear()}-${String(id).padStart(5, '0')}`;
  const createdAt = nowIso();
  const created = {
    id,
    recordKey,
    type,
    title,
    description: body.description ?? null,
    status,
    priority,
    service: body.service ?? null,
    affectedAsset: body.affectedAsset ?? null,
    owner: body.owner ?? null,
    requester: body.requester ?? null,
    dueDate: body.dueDate ?? null,
    createdAt,
    updatedAt: createdAt,
    version: 0,
  };
  records.unshift(created);
  res.status(201).json(created);
});

app.get('/api/v1/records/:id', (req, res) => {
  const id = Number(req.params.id);
  const found = records.find((r) => r.id === id);
  if (!found) return res.status(404).json({ error: `Record ${req.params.id} not found` });
  res.json(found);
});

app.put('/api/v1/records/:id', (req, res) => {
  const id = Number(req.params.id);
  const found = records.find((r) => r.id === id);
  if (!found) return res.status(404).json({ error: `Record ${req.params.id} not found` });
  const body = req.body || {};
  const type = String(body.type || found.type).toUpperCase();
  const title = String(body.title ?? found.title).trim();
  if (!RECORD_TYPES.has(type) || !title) {
    return res.status(400).json({ error: 'Valid type and non-blank title are required.' });
  }
  found.type = type;
  found.title = title;
  found.description = body.description ?? found.description;
  found.status = body.status ? String(body.status).toUpperCase() : found.status;
  found.priority = body.priority ? String(body.priority).toUpperCase() : found.priority;
  found.service = body.service ?? found.service;
  found.affectedAsset = body.affectedAsset ?? found.affectedAsset;
  found.owner = body.owner ?? found.owner;
  found.requester = body.requester ?? found.requester;
  found.dueDate = body.dueDate ?? found.dueDate;
  found.updatedAt = nowIso();
  found.version += 1;
  res.json(found);
});

app.delete('/api/v1/records/:id', (req, res) => {
  const id = Number(req.params.id);
  const found = records.find((r) => r.id === id);
  if (!found) return res.status(404).json({ error: `Record ${req.params.id} not found` });
  found.status = 'CLOSED';
  found.updatedAt = nowIso();
  found.version += 1;
  res.status(204).end();
});

// Change management endpoints
app.get('/api/v1/changes', (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const page = Math.max(0, Number.parseInt(String(req.query.page ?? '0'), 10) || 0);
  const size = Math.min(100, Math.max(1, Number.parseInt(String(req.query.size ?? '20'), 10) || 20));
  let list = changes
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  if (q) {
    list = list.filter(
      (c) =>
        c.title.toLowerCase().includes(q) || c.changeKey.toLowerCase().includes(q)
    );
  }
  const start = page * size;
  res.json({
    content: list.slice(start, start + size),
    totalElements: list.length,
    totalPages: Math.max(1, Math.ceil(list.length / size)),
    number: page,
    size,
  });
});

app.post('/api/v1/changes', (req, res) => {
  const b = req.body || {};
  const changeType = String(b.changeType || '').toUpperCase();
  if (!b.title?.trim() || !b.description?.trim() || !CHANGE_TYPES.has(changeType) || !b.priority?.trim()) {
    return res.status(400).json({ error: 'title, description, changeType, and priority are required.' });
  }
  const id = crypto.randomUUID();
  const actor = actorFrom(req, b.requester);
  const createdAt = nowIso();
  const item = {
    id,
    changeKey: `CHG-${new Date().getUTCFullYear()}-${id.slice(0, 8).toUpperCase()}`,
    title: b.title.trim(),
    description: b.description.trim(),
    changeType,
    status: 'DRAFT',
    priority: String(b.priority).toUpperCase(),
    businessService: b.businessService ?? null,
    affectedSystem: b.affectedSystem ?? null,
    affectedAssets: b.affectedAssets ?? null,
    requester: actor,
    implementer: b.implementer ?? null,
    businessOwner: b.businessOwner ?? null,
    technicalOwner: b.technicalOwner ?? null,
    businessJustification: b.businessJustification ?? null,
    implementationPlan: b.implementationPlan ?? null,
    testPlan: b.testPlan ?? null,
    testEvidenceRef: b.testEvidenceRef ?? null,
    rollbackPlan: b.rollbackPlan ?? null,
    backupVerified: Boolean(b.backupVerified),
    securityImpact: b.securityImpact ?? null,
    businessImpact: b.businessImpact ?? null,
    riskScore: b.riskScore ?? null,
    plannedStart: b.plannedStart ?? null,
    plannedEnd: b.plannedEnd ?? null,
    actualStart: null,
    actualEnd: null,
    implementationResult: null,
    postReview: null,
    createdAt,
    updatedAt: createdAt,
  };
  changes.unshift(item);
  changeApprovals.set(id, []);
  addAudit(id, actor, 'CREATE', 'Change request created');
  res.status(201).json(item);
});

app.get('/api/v1/changes/:id', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  res.json(c);
});

app.post('/api/v1/changes/:id/submit', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'DRAFT') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected DRAFT but found ${c.status}` });
  }
  if (
    !c.businessJustification?.trim() ||
    !c.implementationPlan?.trim() ||
    !c.testPlan?.trim() ||
    !c.rollbackPlan?.trim() ||
    !c.businessService?.trim() ||
    !c.affectedSystem?.trim()
  ) {
    return res.status(409).json({
      error:
        'Business justification, service, affected system, implementation, test and rollback plans are mandatory before submission.',
    });
  }
  if (['CORE_BANKING', 'MAJOR', 'EMERGENCY'].includes(c.changeType) && !c.backupVerified) {
    return res.status(409).json({
      error: 'Backup verification is mandatory for major, emergency and core banking changes.',
    });
  }
  if (c.plannedStart && c.plannedEnd && new Date(c.plannedEnd) <= new Date(c.plannedStart)) {
    return res.status(409).json({ error: 'Planned end must be later than planned start.' });
  }
  c.status = 'ASSESSMENT';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'SUBMIT', 'Submitted for impact and security assessment');
  res.json(c);
});

app.post('/api/v1/changes/:id/assess', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'ASSESSMENT') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected ASSESSMENT but found ${c.status}` });
  }
  const { riskScore, securityImpact, businessImpact } = req.body || {};
  if (riskScore == null || riskScore < 1 || riskScore > 25) {
    return res.status(409).json({ error: 'Risk score must be between 1 and 25.' });
  }
  c.riskScore = riskScore;
  c.securityImpact = securityImpact ?? null;
  c.businessImpact = businessImpact ?? null;
  c.status = 'PENDING_APPROVAL';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'ASSESS', `Risk score=${riskScore}; assessment completed`);
  res.json(c);
});

app.post('/api/v1/changes/:id/decisions', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'PENDING_APPROVAL') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected PENDING_APPROVAL but found ${c.status}` });
  }
  const actor = actorFrom(req);
  const stage = String(req.body?.stage || '').toUpperCase();
  const decision = String(req.body?.decision || '').toUpperCase();
  const comments = req.body?.comments ?? '';
  if (!APPROVAL_STAGES.includes(stage)) {
    return res.status(409).json({ error: 'Unsupported approval stage.' });
  }
  if (
    actor.toLowerCase() === String(c.requester || '').toLowerCase() ||
    (c.implementer && actor.toLowerCase() === c.implementer.toLowerCase())
  ) {
    return res.status(403).json({ error: 'Requester or implementer cannot approve their own change.' });
  }
  if (decision !== 'APPROVE' && decision !== 'REJECT') {
    return res.status(409).json({ error: 'Decision must be APPROVE or REJECT.' });
  }
  const prior = changeApprovals.get(c.id) || [];
  if (prior.some((x) => x.stage === stage)) {
    return res.status(409).json({ error: 'An approval decision already exists for this stage.' });
  }
  const idx = APPROVAL_STAGES.indexOf(stage);
  if (idx > 0 && !prior.some((x) => x.stage === APPROVAL_STAGES[idx - 1] && x.decision === 'APPROVE')) {
    return res.status(409).json({ error: 'Approval stages must be completed in order.' });
  }
  prior.push({
    id: crypto.randomUUID(),
    stage,
    approver: actor,
    decision,
    comments,
    decidedAt: nowIso(),
  });
  changeApprovals.set(c.id, prior);
  if (decision === 'REJECT') c.status = 'REJECTED';
  else if (stage === 'CAB') c.status = 'APPROVED';
  c.updatedAt = nowIso();
  addAudit(c.id, actor, `APPROVAL_${decision}`, `${stage}: ${comments}`);
  res.json(c);
});

app.post('/api/v1/changes/:id/schedule', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'APPROVED') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected APPROVED but found ${c.status}` });
  }
  const { start, end } = req.body || {};
  if (!start || !end || new Date(end) <= new Date(start)) {
    return res.status(409).json({ error: 'A valid approved maintenance window is required.' });
  }
  c.plannedStart = start;
  c.plannedEnd = end;
  c.status = 'SCHEDULED';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'SCHEDULE', 'Maintenance window scheduled');
  res.json(c);
});

app.post('/api/v1/changes/:id/start', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'SCHEDULED') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected SCHEDULED but found ${c.status}` });
  }
  if (!c.backupVerified) {
    return res.status(409).json({ error: 'Backup verification must be confirmed before implementation.' });
  }
  c.actualStart = nowIso();
  c.status = 'IMPLEMENTING';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'START_IMPLEMENTATION', 'Implementation started');
  res.json(c);
});

app.post('/api/v1/changes/:id/implementation', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'IMPLEMENTING') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected IMPLEMENTING but found ${c.status}` });
  }
  const result = req.body?.result;
  if (!result || !String(result).trim()) {
    return res.status(409).json({ error: 'Implementation result is required.' });
  }
  c.implementationResult = result;
  c.actualEnd = nowIso();
  c.status = 'VERIFYING';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'IMPLEMENTATION_RECORDED', result);
  res.json(c);
});

app.post('/api/v1/changes/:id/close', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'VERIFYING') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected VERIFYING but found ${c.status}` });
  }
  const postReview = req.body?.postReview;
  if (!postReview || !String(postReview).trim()) {
    return res.status(409).json({ error: 'Post-implementation review is mandatory.' });
  }
  c.postReview = postReview;
  c.status = 'COMPLETED';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'CLOSE', 'Post-implementation review completed');
  res.json(c);
});

app.get('/api/v1/changes/:id/history', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  res.json(changeAudits.get(c.id) || []);
});

app.get('/api/v1/changes/:id/approvals', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  res.json(changeApprovals.get(c.id) || []);
});

// Serve built frontend static assets, or fall back to Vite middleware if dist is missing
const distDir = path.join(__dirname, 'frontend', 'dist');
const distIndex = path.join(distDir, 'index.html');
const staticMiddleware = express.static(distDir);
let viteMiddlewarePromise = null;

function getViteMiddleware() {
  if (!viteMiddlewarePromise) {
    viteMiddlewarePromise = import('vite').then(({ createServer }) =>
      createServer({
        root: path.join(__dirname, 'frontend'),
        configFile: path.join(__dirname, 'frontend', 'vite.config.ts'),
        server: { middlewareMode: true, hmr: false },
        appType: 'spa',
      }).then((vite) => vite.middlewares)
    );
  }
  return viteMiddlewarePromise;
}

app.use((req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/actuator/')) {
    return next();
  }
  if (fs.existsSync(distIndex)) {
    return staticMiddleware(req, res, () => {
      if (req.method !== 'GET') return next();
      res.sendFile(distIndex);
    });
  }
  getViteMiddleware()
    .then((middlewares) => middlewares(req, res, next))
    .catch(next);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`BITSCOM server listening on http://0.0.0.0:${PORT}`);
});
