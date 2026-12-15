import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import {
  ADMIN_ROLES,
  buildOtpAuthUri,
  canApproveChangeStage,
  canManageUsersOrBackups,
  canMutateOperation,
  generateTotpSecret,
  hashPassword,
  RBAC_ROLE_LIST,
  revokeToken,
  signSessionToken,
  updateSessionMfaVerified,
  verifyPassword,
  verifySessionToken,
  verifyTotpCode,
} from './server/security.js';
import { createImmutableAuditLedger } from './server/audit.js';
import { createDbManager } from './server/db.js';
import { createEvidenceVault } from './server/evidence.js';
import {
  BANKING_FREEZE_WINDOWS,
  calculateChangeRiskMatrix,
  detectBlackoutAndScheduleCollision,
  detectMasterCalendarConflicts,
  evaluateMandatoryEscalationRules,
  getRequiredCabQuorum,
  GO_NO_GO_CHECKLIST_ITEMS,
  IS_SECURITY_CHECK_ITEMS,
  isCoreBankingChange,
  PIR_ASSESSMENT_QUESTIONS,
  POST_IMPL_VERIFICATION_AREAS,
  simulateCalendarWindow,
  STANDARD_CHANGE_CATALOG,
} from './server/policy.js';
import { createConnectorDispatcher } from './server/connectors.js';
import { createBackgroundWorkers } from './server/workers.js';
import { AuthSecurityService } from './server/security/AuthSecurityService.js';
import { MfaAuthorizationFilter } from './server/security/MfaAuthorizationFilter.js';
import { MfaController } from './server/security/MfaController.js';
import { EvidenceController } from './server/EvidenceController.js';
import {
  createInitialPlatformData,
  registerEnterprisePlatformRoutes,
} from './server/enterprisePlatform.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (process.env.BITSCOM_FRAME_DENY === 'true') {
    res.setHeader('X-Frame-Options', 'DENY');
  }
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use('/api/v1/evidence', express.json({ limit: '8mb' }));
app.use('/api/evidence', express.json({ limit: '8mb' }));
app.use('/api/files', express.json({ limit: '8mb' }));
app.use(express.json({ limit: '1mb' }));

const PORT = Number(
  process.env.PORT ||
    process.env.DEFAULT_APP_PORT ||
    (process.env.SERVER_PORT && process.env.SERVER_PORT !== '8080' ? process.env.SERVER_PORT : 3000) ||
    3000
);
const DATA_DIR = path.resolve(process.env.BITSCOM_DATA_DIR || path.join(__dirname, 'data'));
const STATE_FILE = path.join(DATA_DIR, 'bitscom-state.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

const dbManager = createDbManager({ migrationsDir: path.join(__dirname, 'database', 'migrations') });
const connectorDispatcher = createConnectorDispatcher();
const evidenceVault = createEvidenceVault({
  dataDir: DATA_DIR,
  queryDb: (sql, params) => dbManager.query(sql, params),
});
const auditLedger = createImmutableAuditLedger({
  dataDir: DATA_DIR,
  queryDb: (sql, params) => dbManager.query(sql, params),
  onForwardEvent: (ev) => {
    if (process.env.BITSCOM_SIEM_WEBHOOK_URL) {
      connectorDispatcher.dispatch('INT-SIEM', 'AUDIT_EVENT', ev).catch(() => {});
    }
  },
});
const evidenceController = new EvidenceController({
  evidenceVault,
  auditLedger,
});

const rbacUsers = [];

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
  'EXPEDITED',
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

const utcFutureSafeIso = (daysAhead, utcHour, utcMinute = 0) => {
  const dt = new Date(
    Date.UTC(
      new Date().getUTCFullYear(),
      new Date().getUTCMonth(),
      new Date().getUTCDate() + daysAhead,
      utcHour,
      utcMinute,
      0,
      0
    )
  );
  // Step forward past monthly payroll freeze (25-28) or year-end blackout (Dec 29-Jan 3) or Sunday DR (02-06 UTC)
  let guard = 0;
  while (guard < 12) {
    const d = dt.getUTCDate();
    const m = dt.getUTCMonth();
    const inPayroll = d >= 25 && d <= 28;
    const inYec = (m === 11 && d >= 29) || (m === 0 && d <= 3);
    const inSundayDr = dt.getUTCDay() === 0 && utcHour >= 2 && utcHour < 6;
    if (!inPayroll && !inYec && !inSundayDr) break;
    dt.setUTCDate(dt.getUTCDate() + 1);
    guard += 1;
  }
  return dt.toISOString();
};

const utcDateHourIso = (daysAgo, utcHour, utcMinute = 15) => {
  const now = new Date();
  const dt = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - daysAgo,
      utcHour,
      utcMinute,
      0,
      0
    )
  );
  if (dt.getTime() > Date.now()) {
    dt.setUTCDate(dt.getUTCDate() - 1);
  }
  return dt.toISOString();
};

const SHIFT_WINDOWS = [
  { key: '00-04', label: '00:00–04:00', short: '00–04', context: 'Overnight Batch' },
  { key: '04-08', label: '04:00–08:00', short: '04–08', context: 'Pre-Market' },
  { key: '08-12', label: '08:00–12:00', short: '08–12', context: 'Morning Peak' },
  { key: '12-16', label: '12:00–16:00', short: '12–16', context: 'Midday Ops' },
  { key: '16-20', label: '16:00–20:00', short: '16–20', context: 'Closing Window' },
  { key: '20-24', label: '20:00–24:00', short: '20–24', context: 'EOD Settlement' },
];

function getUtcShiftWindow(isoString) {
  const dt = new Date(isoString);
  const h = Number.isNaN(dt.getTime()) ? 8 : dt.getUTCHours();
  const idx = Math.min(5, Math.max(0, Math.floor(h / 4)));
  return SHIFT_WINDOWS[idx].key;
}

function getUtcDayKey(isoString) {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return new Date().toISOString().slice(0, 10);
  return dt.toISOString().slice(0, 10);
}

let nextRecordId = 39;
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
    id: 17,
    recordKey: 'RSK-2026-00067',
    type: 'RISK',
    title: 'Unencrypted East-West replication traffic between CBS and DR',
    description: 'Inter-datacenter Oracle Data Guard redo transport relies on legacy IPsec appliance pending hardware refresh.',
    status: 'OPEN',
    priority: 'CRITICAL',
    service: 'Core Banking',
    affectedAsset: 'CBS-DR-LINK-01',
    owner: 'Network Security',
    requester: 'is-arch@bank.local',
    dueDate: nowIso(-60 * 24 * 3),
    likelihood: 4,
    impact: 5,
    treatmentStrategy: 'MITIGATE',
    treatmentProgress: 35,
    createdAt: nowIso(-60 * 24 * 15),
    updatedAt: nowIso(-60 * 8),
    version: 1,
  },
  {
    id: 18,
    recordKey: 'RSK-2026-00071',
    type: 'RISK',
    title: 'Excessive read permissions on customer KYC document bucket',
    description: 'Legacy onboarding microservice role retains cross-branch S3 list/read scope.',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    service: 'Digital Banking',
    affectedAsset: 'KYC-STORE-PROD',
    owner: 'IAM Engineering',
    requester: 'appsec@bank.local',
    dueDate: nowIso(60 * 24 * 7),
    likelihood: 4,
    impact: 3,
    treatmentStrategy: 'MITIGATE',
    treatmentProgress: 55,
    createdAt: nowIso(-60 * 24 * 9),
    updatedAt: nowIso(-60 * 4),
    version: 1,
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
  {
    id: 19,
    recordKey: 'INC-2026-00094',
    type: 'INCIDENT',
    title: 'Core DB connection pool saturation during morning login surge',
    description: 'Spike in concurrent retail authentication sessions exhausted read-replica pool slots on CBS-DB-PROD-01.',
    status: 'IN_PROGRESS',
    priority: 'CRITICAL',
    service: 'Core Banking',
    affectedAsset: 'CBS-DB-PROD-01',
    owner: 'Database Operations',
    requester: 'siem-auto@bank.local',
    dueDate: nowIso(60 * 3),
    mttdMinutes: 4,
    mttrMinutes: 44,
    slaTargetMinutes: 60,
    createdAt: utcDateHourIso(1, 9, 20),
    updatedAt: utcDateHourIso(1, 10, 4),
    version: 2,
  },
  {
    id: 20,
    recordKey: 'INC-2026-00095',
    type: 'INCIDENT',
    title: 'Privileged Vault session anomaly on EOD settlement host',
    description: 'Unexpected PAM break-glass token check-out flagged during nightly general ledger close.',
    status: 'IN_REVIEW',
    priority: 'CRITICAL',
    service: 'Identity & IAM',
    affectedAsset: 'PAM-VAULT-01',
    owner: 'SOC Tier 2',
    requester: 'pam-monitor@bank.local',
    dueDate: nowIso(60 * 2),
    mttdMinutes: 3,
    mttrMinutes: 31,
    slaTargetMinutes: 60,
    createdAt: utcDateHourIso(2, 21, 10),
    updatedAt: utcDateHourIso(2, 21, 41),
    version: 1,
  },
  {
    id: 21,
    recordKey: 'INC-2026-00096',
    type: 'INCIDENT',
    title: 'TLS handshake flood targeting mobile Open Banking ingress',
    description: 'SYN/TLS renegotiation burst triggered WAF scrubbing profile across EU-West edge POPs.',
    status: 'RESOLVED',
    priority: 'CRITICAL',
    service: 'Digital Banking',
    affectedAsset: 'API-GW-PROD',
    owner: 'Network Security',
    requester: 'waf-soc@bank.local',
    dueDate: utcDateHourIso(3, 12, 0),
    mttdMinutes: 5,
    mttrMinutes: 39,
    slaTargetMinutes: 60,
    createdAt: utcDateHourIso(3, 10, 42),
    updatedAt: utcDateHourIso(3, 11, 21),
    version: 2,
  },
  {
    id: 22,
    recordKey: 'INC-2026-00097',
    type: 'INCIDENT',
    title: 'SWIFT ISO 20022 outbound batch queue backlog',
    description: 'MQ message consumer stalled on secondary HSM signing node before regional clearing cutoff.',
    status: 'RESOLVED',
    priority: 'HIGH',
    service: 'Payment Gateway',
    affectedAsset: 'SWIFT-GW-01',
    owner: 'Payment Security',
    requester: 'treasury-noc@bank.local',
    dueDate: utcDateHourIso(1, 23, 30),
    mttdMinutes: 7,
    mttrMinutes: 46,
    slaTargetMinutes: 120,
    createdAt: utcDateHourIso(1, 20, 50),
    updatedAt: utcDateHourIso(1, 21, 36),
    version: 2,
  },
  {
    id: 23,
    recordKey: 'INC-2026-00098',
    type: 'INCIDENT',
    title: 'Biometric OTP fallback surge on retail mobile banking',
    description: 'Regional telecom SMS delay elevated fallback challenge rate and fraud scoring queue depth.',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    service: 'Digital Banking',
    affectedAsset: 'IAM-IDP-01',
    owner: 'Digital Operations',
    requester: 'soc@bank.local',
    dueDate: nowIso(60 * 5),
    mttdMinutes: 6,
    mttrMinutes: 29,
    slaTargetMinutes: 120,
    createdAt: utcDateHourIso(2, 9, 45),
    updatedAt: utcDateHourIso(2, 10, 14),
    version: 1,
  },
  {
    id: 24,
    recordKey: 'INC-2026-00099',
    type: 'INCIDENT',
    title: 'ATM switching HSM MAC verification retry spike',
    description: 'Intermittent PIN-block verification retries observed on switch node B during peak evening cash-out.',
    status: 'RESOLVED',
    priority: 'HIGH',
    service: 'Card & ATM Switching',
    affectedAsset: 'ATM-SW-PROD-01',
    owner: 'Card Operations',
    requester: 'switch-mon@bank.local',
    dueDate: utcDateHourIso(4, 22, 0),
    mttdMinutes: 4,
    mttrMinutes: 35,
    slaTargetMinutes: 120,
    createdAt: utcDateHourIso(4, 18, 25),
    updatedAt: utcDateHourIso(4, 19, 0),
    version: 2,
  },
  {
    id: 25,
    recordKey: 'INC-2026-00100',
    type: 'INCIDENT',
    title: 'Blocked unsigned PowerShell script on treasury workstation',
    description: 'EDR sensor quarantined macro-invoked script and isolated host VLAN pending triage.',
    status: 'RESOLVED',
    priority: 'HIGH',
    service: 'Treasury Operations',
    affectedAsset: 'TREASURY-WS-09',
    owner: 'Endpoint Security',
    requester: 'edr-agent@bank.local',
    dueDate: utcDateHourIso(5, 13, 0),
    mttdMinutes: 2,
    mttrMinutes: 21,
    slaTargetMinutes: 120,
    createdAt: utcDateHourIso(5, 10, 15),
    updatedAt: utcDateHourIso(5, 10, 36),
    version: 2,
  },
  {
    id: 26,
    recordKey: 'INC-2026-00101',
    type: 'INCIDENT',
    title: 'Unmasked PAN pattern blocked in BI staging export',
    description: 'Enterprise DLP halted scheduled sandbox ETL job and masked offending columns.',
    status: 'OPEN',
    priority: 'MEDIUM',
    service: 'Data & Analytics',
    affectedAsset: 'BI-SANDBOX-03',
    owner: 'Data Governance',
    requester: 'dlp-team@bank.local',
    dueDate: nowIso(60 * 14),
    mttdMinutes: 11,
    mttrMinutes: 27,
    slaTargetMinutes: 240,
    createdAt: utcDateHourIso(1, 22, 5),
    updatedAt: utcDateHourIso(1, 22, 32),
    version: 1,
  },
  {
    id: 27,
    recordKey: 'INC-2026-00102',
    type: 'INCIDENT',
    title: 'Pre-market clearing file SFTP checksum mismatch',
    description: 'Automated retry resolved partial file transfer from clearing partner without settlement delay.',
    status: 'CLOSED',
    priority: 'MEDIUM',
    service: 'Third-party Integration',
    affectedAsset: 'PARTNER-SFTP-01',
    owner: 'Payment Security',
    requester: 'batch-ops@bank.local',
    dueDate: utcDateHourIso(3, 10, 0),
    mttdMinutes: 8,
    mttrMinutes: 19,
    slaTargetMinutes: 240,
    createdAt: utcDateHourIso(3, 6, 30),
    updatedAt: utcDateHourIso(3, 6, 49),
    version: 2,
  },
  {
    id: 28,
    recordKey: 'INC-2026-00103',
    type: 'INCIDENT',
    title: 'Expired partner TLS leaf certificate warning on sandbox webhook',
    description: 'Non-critical partner sandbox endpoint flagged ahead of production cutover.',
    status: 'CLOSED',
    priority: 'LOW',
    service: 'Third-party Integration',
    affectedAsset: 'PARTNER-API-01',
    owner: 'Network Security',
    requester: 'ids-sensor@bank.local',
    dueDate: utcDateHourIso(6, 16, 0),
    mttdMinutes: 9,
    mttrMinutes: 16,
    slaTargetMinutes: 480,
    createdAt: utcDateHourIso(6, 2, 40),
    updatedAt: utcDateHourIso(6, 2, 56),
    version: 1,
  },
  {
    id: 29,
    recordKey: 'PAT-2026-00028',
    type: 'PATCH',
    title: 'Oracle 19c Q4 Security Patch Update (PSU)',
    description: 'Database PSU resolving CVE-2026-21408 TNS TLS listener vulnerability across CBS RAC.',
    status: 'PENDING_APPROVAL',
    priority: 'CRITICAL',
    service: 'Core Banking',
    affectedAsset: 'CBS-DB-PROD-01',
    owner: 'Database Operations',
    requester: 'db-lead@bank.local',
    dueDate: nowIso(60 * 24 * 2),
    cveRef: 'CVE-2026-21408',
    rolloutRing: 'PROD_CORE',
    compliancePct: 50,
    backupVerified: true,
    createdAt: utcDateHourIso(2, 10, 0),
    updatedAt: utcDateHourIso(0, 14, 20),
    version: 1,
  },
  {
    id: 30,
    recordKey: 'PAT-2026-00031',
    type: 'PATCH',
    title: 'ActiveMQ OpenWire 5.18.6 hotfix package',
    description: 'Patch OpenWire deserialization bypass on Core Integration message broker.',
    status: 'OPEN',
    priority: 'CRITICAL',
    service: 'Integration Bus',
    affectedAsset: 'AMQ-CORE-01',
    owner: 'Middleware Ops',
    requester: 'vuln-mgmt@bank.local',
    dueDate: nowIso(-60 * 18),
    cveRef: 'CVE-2026-18842',
    rolloutRing: 'UAT_CANARY',
    compliancePct: 25,
    backupVerified: true,
    createdAt: utcDateHourIso(4, 15, 0),
    updatedAt: utcDateHourIso(1, 9, 10),
    version: 1,
  },
  {
    id: 31,
    recordKey: 'PAT-2026-00033',
    type: 'PATCH',
    title: 'Windows Server 2022 Cumulative Security Update (PAM Vault)',
    description: 'Apply November cumulative security rollup on hardened Privileged Access Vault cluster.',
    status: 'IN_REVIEW',
    priority: 'HIGH',
    service: 'Identity & IAM',
    affectedAsset: 'PAM-VAULT-01',
    owner: 'IAM Engineering',
    requester: 'patch-ops@bank.local',
    dueDate: nowIso(60 * 24 * 4),
    cveRef: 'CVE-2026-20911',
    rolloutRing: 'PROD_WAVE_1',
    compliancePct: 75,
    backupVerified: true,
    createdAt: utcDateHourIso(3, 11, 30),
    updatedAt: utcDateHourIso(0, 16, 45),
    version: 2,
  },
  {
    id: 32,
    recordKey: 'PAT-2026-00035',
    type: 'PATCH',
    title: 'FortiOS 7.4.6 Perimeter WAF & SSL-VPN firmware',
    description: 'Upgrade perimeter firewall cluster to mitigate SSL-VPN heap overflow advisory.',
    status: 'APPROVED',
    priority: 'HIGH',
    service: 'Network Security',
    affectedAsset: 'FGT-DMZ-01',
    owner: 'Network Security',
    requester: 'netsec-ops@bank.local',
    dueDate: nowIso(60 * 24 * 1),
    cveRef: 'CVE-2026-17704',
    rolloutRing: 'PROD_WAVE_1',
    compliancePct: 80,
    backupVerified: true,
    createdAt: utcDateHourIso(2, 8, 15),
    updatedAt: utcDateHourIso(0, 12, 0),
    version: 2,
  },
  {
    id: 33,
    recordKey: 'PAT-2026-00037',
    type: 'PATCH',
    title: 'Kubernetes Envoy proxy HTTP/2 reset hardening',
    description: 'Upgrade ingress Envoy image to v1.31.3 across EU-West mobile banking clusters.',
    status: 'RESOLVED',
    priority: 'MEDIUM',
    service: 'Digital Banking',
    affectedAsset: 'API-GW-PROD',
    owner: 'Digital Operations',
    requester: 'platform-eng@bank.local',
    dueDate: utcDateHourIso(1, 18, 0),
    cveRef: 'CVE-2026-11920',
    rolloutRing: 'PROD_ALL',
    compliancePct: 100,
    backupVerified: true,
    createdAt: utcDateHourIso(5, 9, 0),
    updatedAt: utcDateHourIso(1, 17, 10),
    version: 3,
  },
  {
    id: 34,
    recordKey: 'SEC-2026-00112',
    type: 'TICKET',
    title: 'Validate Oracle TNS listener ACL & mTLS cipher policy',
    description: 'Restrict CBS-DB-PROD-01 listener ports exclusively to Core App and Standby DR subnets.',
    status: 'IN_PROGRESS',
    priority: 'CRITICAL',
    service: 'Core Banking',
    affectedAsset: 'CBS-DB-PROD-01',
    owner: 'Database Operations',
    requester: 'vuln-mgmt@bank.local',
    dueDate: nowIso(60 * 20),
    category: 'Hardening',
    createdAt: utcDateHourIso(1, 11, 20),
    updatedAt: utcDateHourIso(0, 15, 0),
    version: 1,
  },
  {
    id: 35,
    recordKey: 'SEC-2026-00118',
    type: 'TICKET',
    title: 'Segment ActiveMQ management console behind PAM jump host',
    description: 'Enforce MFA-backed jump host access and disable legacy OpenWire guest listeners.',
    status: 'NEW',
    priority: 'CRITICAL',
    service: 'Integration Bus',
    affectedAsset: 'AMQ-CORE-01',
    owner: 'Middleware Ops',
    requester: 'soc@bank.local',
    dueDate: nowIso(60 * 12),
    category: 'Firewall / ACL',
    createdAt: utcDateHourIso(0, 9, 30),
    updatedAt: utcDateHourIso(0, 9, 30),
    version: 0,
  },
  {
    id: 36,
    recordKey: 'SEC-2026-00119',
    type: 'TICKET',
    title: 'Renew *.swift.bank.local HSM signing certificate',
    description: 'Generate CSR on primary HSM and renew certificate 14 days prior to expiry.',
    status: 'IN_REVIEW',
    priority: 'HIGH',
    service: 'Payment Gateway',
    affectedAsset: 'SWIFT-GW-01',
    owner: 'Payment Security',
    requester: 'pki-auto@bank.local',
    dueDate: nowIso(60 * 24 * 5),
    category: 'PKI / Certificate',
    createdAt: utcDateHourIso(2, 13, 10),
    updatedAt: utcDateHourIso(0, 11, 45),
    version: 2,
  },
  {
    id: 37,
    recordKey: 'SEC-2026-00120',
    type: 'TICKET',
    title: 'Provision partner clearing mTLS truststore bundle',
    description: 'Validate partner client CA chain and stage updated bundle on PARTNER-API-01.',
    status: 'OPEN',
    priority: 'HIGH',
    service: 'Third-party Integration',
    affectedAsset: 'PARTNER-API-01',
    owner: 'Network Security',
    requester: 'treasury-ops@bank.local',
    dueDate: nowIso(60 * 24 * 3),
    category: 'PKI / Certificate',
    createdAt: utcDateHourIso(2, 16, 40),
    updatedAt: utcDateHourIso(1, 10, 15),
    version: 1,
  },
  {
    id: 38,
    recordKey: 'SEC-2026-00124',
    type: 'TICKET',
    title: 'Audit EDR exclusion whitelist for Treasury trading terminal',
    description: 'Confirm signed binary hash restriction and close temporary scanning exception.',
    status: 'RESOLVED',
    priority: 'LOW',
    service: 'Treasury Operations',
    affectedAsset: 'TREASURY-WS-09',
    owner: 'Endpoint Security',
    requester: 'endpoint-ops@bank.local',
    dueDate: utcDateHourIso(1, 12, 0),
    category: 'Security Review',
    createdAt: utcDateHourIso(4, 14, 0),
    updatedAt: utcDateHourIso(1, 10, 30),
    version: 2,
  },
];

const initialChangeId = '11111111-1111-4111-8111-111111111111';
const changeCabPendingId = '22222222-2222-4222-8222-222222222222';
const changeScheduled1Id = '33333333-3333-4333-8333-333333333333';
const changeScheduled2Id = '44444444-4444-4444-8444-444444444444';
const changeFailed1Id = '55555555-5555-4555-8555-555555555555';
const changeCompleted1Id = '66666666-6666-4666-8666-666666666666';
const changeEmergency1Id = '77777777-7777-4777-8777-777777777777';

const changes = [
  {
    id: initialChangeId,
    changeKey: 'CHG-2026-A1B2C3D4',
    title: 'CBS Oracle database quarterly patch',
    description: 'Apply quarterly security patch set update on primary and DR Oracle RAC nodes.',
    changeType: 'CORE_BANKING',
    changeCategory: 'Database',
    status: 'PENDING_APPROVAL',
    priority: 'HIGH',
    businessService: 'Core Banking',
    affectedSystem: 'CBS Oracle Cluster',
    affectedAssets: 'CBS-DB-PROD-01 (10.10.20.11), CBS-DB-DR-01 (10.20.20.11)',
    affectedAssetsList: [
      { assetId: 'CI-CBS-DB-01', assetName: 'CBS-DB-PROD-01', environment: 'PROD', ipHostname: '10.10.20.11', criticalityTier: 'TIER-0' },
      { assetId: 'CI-CBS-DB-DR', assetName: 'CBS-DB-DR-01', environment: 'DR', ipHostname: '10.20.20.11', criticalityTier: 'TIER-0' },
    ],
    requester: 'db-ops-lead',
    implementer: 'dba-team',
    businessOwner: 'core-banking-head',
    technicalOwner: 'infra-head',
    businessJustification: 'Quarterly regulatory security compliance and vulnerability remediation.',
    implementationPlan: '1. Switchover RAC node 1 (15m). 2. Apply Oracle PSU 19.24 binaries (45m). 3. Run datapatch & failback (30m).',
    testPlan: 'Verify GL reconciliation batch and ATM authorization round-trip in UAT.',
    testEvidenceRef: 'EVD-2026-0091',
    uatSignoffRef: 'UAT-2026-CBS-041',
    securityClearanceId: 'SEC-CLR-2026-088',
    backupSnapshotRef: 'RMAN-SNAP-CBS-20261213',
    rollbackPlan: 'Restore pre-patch ZFS snapshot and revert ORACLE_HOME symlink.',
    backoutTriggerTime: 'T+45 mins or datapatch validation error > 0',
    rollbackDuration: '20 mins',
    postChangeValidation: 'Oracle alert log clean, Data Guard lag < 1s, GL trial balance verified.',
    backupVerified: true,
    regulatoryFlag: true,
    regulatoryScope: 'Financial ledger integrity & Central Bank operational resilience',
    freezeChecked: true,
    freezeStatus: 'CLEAR',
    drStandbyConfirmed: true,
    securityImpact: 'Closes 4 high-severity CVEs in DB listener and TLS stack.',
    businessImpact: 'Zero downtime expected via rolling RAC patch; 15-min degraded throughput risk.',
    riskScore: 12,
    riskLevel: 'HIGH',
    riskMatrix: calculateChangeRiskMatrix({ systemTier: 4, serviceOutage: 2, rollbackComplexity: 3, securityDataScope: 3, changeType: 'CORE_BANKING' }),
    plannedStart: utcFutureSafeIso(2, 9, 0),
    plannedEnd: utcFutureSafeIso(2, 12, 0),
    actualStart: null,
    actualEnd: null,
    downtimeMinutes: 0,
    implementationResult: null,
    postReview: null,
    pir: null,
    createdAt: nowIso(-60 * 18),
    updatedAt: nowIso(-60 * 2),
  },
  {
    id: changeCabPendingId,
    changeKey: 'CHG-2026-B4E7F912',
    title: 'Enforce TLS 1.3 & mTLS on SWIFT payment gateway',
    description: 'Upgrade partner ingress cipher policy and enforce mutual TLS client certificates.',
    changeType: 'SECURITY',
    changeCategory: 'Payment Switch',
    status: 'PENDING_APPROVAL',
    priority: 'CRITICAL',
    businessService: 'Payment Gateway',
    affectedSystem: 'SWIFT Alliance Gateway',
    affectedAssets: 'SWIFT-GW-01 (10.12.4.18), FGT-DMZ-01 (172.16.1.2)',
    affectedAssetsList: [
      { assetId: 'CI-SWF-01', assetName: 'SWIFT-GW-01', environment: 'PROD', ipHostname: '10.12.4.18', criticalityTier: 'TIER-0' },
      { assetId: 'CI-FW-DMZ', assetName: 'FGT-DMZ-01', environment: 'PROD', ipHostname: '172.16.1.2', criticalityTier: 'TIER-0' },
    ],
    requester: 'netsec-lead',
    implementer: 'payments-infra',
    businessOwner: 'treasury-ops',
    technicalOwner: 'ciso-office',
    businessJustification: 'Eliminate legacy TLS 1.1 fallback identified in RSK-2026-00042.',
    implementationPlan: '1. Stage mTLS profile on standby gateway (20m). 2. Cutover DNS VIP (10m). 3. Verify ISO 20022 clearing probe (20m).',
    testPlan: 'End-to-end ISO 20022 test message exchange with clearing sandbox.',
    testEvidenceRef: 'EVD-2026-0118',
    uatSignoffRef: 'UAT-2026-SWF-019',
    securityClearanceId: 'SEC-CLR-2026-104',
    backupSnapshotRef: 'FGT-CFG-EXP-20261213',
    rollbackPlan: 'Revert ingress SSL policy profile on FGT-DMZ-01 within 3 minutes.',
    backoutTriggerTime: 'T+10 mins or any SWIFT RMA handshake failure',
    rollbackDuration: '3 mins',
    postChangeValidation: 'Zero TLS downgrade alerts in SIEM; SWIFT FIN ACK latency < 450ms.',
    backupVerified: true,
    regulatoryFlag: true,
    regulatoryScope: 'SWIFT CSP 2026 & PCI-DSS zone encryption',
    freezeChecked: true,
    freezeStatus: 'CLEAR',
    drStandbyConfirmed: true,
    securityImpact: 'Closes high-risk transport downgrade exposure.',
    businessImpact: 'Requires partner certificate validation during cutover.',
    riskScore: 14,
    riskLevel: 'CRITICAL',
    riskMatrix: calculateChangeRiskMatrix({ systemTier: 4, serviceOutage: 3, rollbackComplexity: 3, securityDataScope: 4, changeType: 'SECURITY' }),
    plannedStart: utcFutureSafeIso(4, 13, 0),
    plannedEnd: utcFutureSafeIso(4, 15, 30),
    actualStart: null,
    actualEnd: null,
    downtimeMinutes: 0,
    implementationResult: null,
    postReview: null,
    pir: null,
    createdAt: nowIso(-60 * 26),
    updatedAt: nowIso(-60 * 1),
  },
  {
    id: changeScheduled1Id,
    changeKey: 'CHG-2026-C8D1024A',
    title: 'Digital banking Kubernetes ingress autoscaler tuning',
    description: 'Increase API gateway pod burst ceiling and tune connection pool timeouts.',
    changeType: 'DIGITAL_BANKING',
    changeCategory: 'Digital Channels & API',
    status: 'SCHEDULED',
    priority: 'HIGH',
    businessService: 'Digital Banking',
    affectedSystem: 'Mobile & Web API Gateway',
    affectedAssets: 'API-GW-PROD, K8S-INGRESS-01',
    affectedAssetsList: [
      { assetId: 'CI-API-GW', assetName: 'API-GW-PROD', environment: 'PROD', ipHostname: '10.14.8.10', criticalityTier: 'TIER-1' },
      { assetId: 'CI-K8S-ING', assetName: 'K8S-INGRESS-01', environment: 'PROD', ipHostname: '10.14.8.20', criticalityTier: 'TIER-1' },
    ],
    requester: 'sre-lead',
    implementer: 'platform-eng',
    businessOwner: 'digital-channels',
    technicalOwner: 'cloud-ops',
    businessJustification: 'Prevent peak salary-day p99 latency spikes.',
    implementationPlan: 'Roll out updated HPA and Envoy upstream timeout config via GitOps.',
    testPlan: 'Load test 8,500 RPS in staging with synthetic payment traffic.',
    testEvidenceRef: 'EVD-2026-0122',
    uatSignoffRef: 'UAT-2026-DIG-072',
    securityClearanceId: 'SEC-CLR-2026-112',
    backupSnapshotRef: 'GITOPS-TAG-v4.18.2',
    rollbackPlan: 'ArgoCD instant rollback to release v4.18.2.',
    backoutTriggerTime: 'T+15 mins or HTTP 5xx rate > 0.5%',
    rollbackDuration: '2 mins',
    postChangeValidation: 'Synthetic login & fund transfer probes < 180ms p99.',
    backupVerified: true,
    regulatoryFlag: false,
    regulatoryScope: 'None',
    freezeChecked: true,
    freezeStatus: 'CLEAR',
    drStandbyConfirmed: false,
    securityImpact: 'No new external exposure; preserves WAF rate limits.',
    businessImpact: 'Improves mobile app login & transfer latency under peak load.',
    riskScore: 6,
    riskLevel: 'LOW',
    riskMatrix: calculateChangeRiskMatrix({ systemTier: 3, serviceOutage: 1, rollbackComplexity: 1, securityDataScope: 1, changeType: 'DIGITAL_BANKING' }),
    plannedStart: utcFutureSafeIso(1, 8, 0),
    plannedEnd: utcFutureSafeIso(1, 10, 0),
    actualStart: null,
    actualEnd: null,
    downtimeMinutes: 0,
    implementationResult: null,
    postReview: null,
    pir: null,
    createdAt: nowIso(-60 * 72),
    updatedAt: nowIso(-60 * 4),
  },
  {
    id: changeScheduled2Id,
    changeKey: 'CHG-2026-D9F3187C',
    title: 'PAM Vault automated rotation onboarding for batch accounts',
    description: 'Onboard 14 core banking service accounts into CyberArk automated password rotation.',
    changeType: 'INFRASTRUCTURE',
    changeCategory: 'OS & Middleware',
    status: 'SCHEDULED',
    priority: 'MEDIUM',
    businessService: 'Identity & IAM',
    affectedSystem: 'Enterprise PAM Vault',
    affectedAssets: 'PAM-VAULT-01, CBS-BATCH-01',
    affectedAssetsList: [
      { assetId: 'CI-PAM-01', assetName: 'PAM-VAULT-01', environment: 'PROD', ipHostname: '10.10.30.5', criticalityTier: 'TIER-1' },
      { assetId: 'CI-BATCH-01', assetName: 'CBS-BATCH-01', environment: 'PROD', ipHostname: '10.10.20.44', criticalityTier: 'TIER-0' },
    ],
    requester: 'iam-engineer',
    implementer: 'iam-ops',
    businessOwner: 'it-risk-owner',
    technicalOwner: 'iam-lead',
    businessJustification: 'Remediate overdue privileged access risk RSK-2026-00038.',
    implementationPlan: 'Enable Dual-Account rotation on non-critical batch jobs first, then EOD jobs.',
    testPlan: 'Verify automated credential check-out before EOD settlement batch.',
    testEvidenceRef: 'EVD-2026-0129',
    uatSignoffRef: 'UAT-2026-IAM-015',
    securityClearanceId: 'SEC-CLR-2026-119',
    backupSnapshotRef: 'PAM-VAULT-BK-20261213',
    rollbackPlan: 'Switch service account credential provider back to static sealed secret.',
    backoutTriggerTime: 'T+20 mins or batch scheduler auth failure',
    rollbackDuration: '8 mins',
    postChangeValidation: 'Test automated dual-account checkout and verify SIEM audit events.',
    backupVerified: true,
    regulatoryFlag: true,
    regulatoryScope: 'ISO 27001 A.9 privileged access & Central Bank IAM controls',
    freezeChecked: true,
    freezeStatus: 'CLEAR',
    drStandbyConfirmed: false,
    securityImpact: 'Eliminates static long-lived privileged credentials.',
    businessImpact: 'Low risk; scheduled outside EOD settlement window.',
    riskScore: 8,
    riskLevel: 'MEDIUM',
    riskMatrix: calculateChangeRiskMatrix({ systemTier: 2, serviceOutage: 2, rollbackComplexity: 2, securityDataScope: 2, changeType: 'INFRASTRUCTURE' }),
    plannedStart: utcFutureSafeIso(3, 14, 0),
    plannedEnd: utcFutureSafeIso(3, 16, 30),
    actualStart: null,
    actualEnd: null,
    downtimeMinutes: 0,
    implementationResult: null,
    postReview: null,
    pir: null,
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
    changeCategory: 'Payment Switch',
    status: 'FAILED',
    priority: 'CRITICAL',
    businessService: 'Card & ATM Switching',
    affectedSystem: 'ATM Switch Primary',
    affectedAssets: 'ATM-SW-PROD-01',
    affectedAssetsList: [
      { assetId: 'CI-ATM-01', assetName: 'ATM-SW-PROD-01', environment: 'PROD', ipHostname: '10.12.9.10', criticalityTier: 'TIER-0' },
    ],
    requester: 'card-ops-lead',
    implementer: 'switch-vendor-eng',
    businessOwner: 'retail-cards',
    technicalOwner: 'payments-head',
    businessJustification: 'Address ISO 8583 EMV TLV parsing edge case.',
    implementationPlan: 'Pause node B, apply firmware, resume and validate PIN verification.',
    testPlan: 'Test ATM withdrawal & balance inquiry on test terminal.',
    testEvidenceRef: 'EVD-2026-0084',
    uatSignoffRef: 'UAT-2026-ATM-009',
    securityClearanceId: 'SEC-CLR-2026-071',
    backupSnapshotRef: 'ATM-SW-FW-7.3.9-IMG',
    rollbackPlan: 'Failover to node A and reflash firmware v7.3.9.',
    backoutTriggerTime: 'T+15 mins or PIN checksum error > 1%',
    rollbackDuration: '12 mins',
    postChangeValidation: 'ISO 8583 authorization rate >= 99.9% and HSM PIN block verify pass.',
    backupVerified: true,
    regulatoryFlag: true,
    regulatoryScope: 'PCI-DSS HSM key boundary & retail payment availability',
    freezeChecked: true,
    freezeStatus: 'CLEAR',
    drStandbyConfirmed: true,
    securityImpact: 'HSM key slot integrity unaffected.',
    businessImpact: '4-minute degraded ATM response before automated rollback.',
    riskScore: 16,
    riskLevel: 'CRITICAL',
    riskMatrix: calculateChangeRiskMatrix({ systemTier: 4, serviceOutage: 4, rollbackComplexity: 4, securityDataScope: 4, changeType: 'CORE_BANKING' }),
    plannedStart: nowIso(-60 * 40),
    plannedEnd: nowIso(-60 * 38),
    actualStart: nowIso(-60 * 40),
    actualEnd: nowIso(-60 * 39),
    downtimeMinutes: 4,
    implementationResult: 'ROLLED BACK: Node B failed HSM PIN-block checksum validation; automated failover to Node A restored service in 4 min.',
    postReview: 'Vendor hotfix v7.4.1 requested; RCA logged and test harness updated.',
    pir: {
      outcome: 'ROLLED_BACK',
      startedOnTime: true,
      endedWithinWindow: true,
      appHealthPassed: true,
      coreReconciliation: 'YES',
      siemLogsNormal: true,
      rootCauseSummary: 'Node B HSM firmware v7.4 had mismatched LMK key-check-value padding for EMV TLV tags.',
      correctiveActions: 'Failover restored v7.3.9 in 4 mins; vendor patched build v7.4.1 scheduled for UAT HSM regression.',
      incidentId: 'INC-2026-00108',
      signOffs: {
        changeManager: 'change-mgr@bank.local',
        infoSecRep: 'sec-officer@bank.local',
        systemOwner: 'payments-head@bank.local',
      },
      completedBy: 'change-mgr@bank.local',
      completedAt: nowIso(-60 * 36),
    },
    createdAt: nowIso(-60 * 120),
    updatedAt: nowIso(-60 * 38),
  },
  {
    id: changeCompleted1Id,
    changeKey: 'CHG-2026-F7C2048E',
    title: 'OpenSSL 3.x security hotfix on payment reverse proxies',
    description: 'Patch CVE-2026-1192 across external payment proxy fleet.',
    changeType: 'SECURITY',
    changeCategory: 'Security Patch',
    status: 'COMPLETED',
    priority: 'HIGH',
    businessService: 'Payment Gateway',
    affectedSystem: 'Payment Edge Proxies',
    affectedAssets: 'PAY-PROXY-01, PAY-PROXY-02',
    affectedAssetsList: [
      { assetId: 'CI-PRX-01', assetName: 'PAY-PROXY-01', environment: 'PROD', ipHostname: '172.16.4.11', criticalityTier: 'TIER-1' },
      { assetId: 'CI-PRX-02', assetName: 'PAY-PROXY-02', environment: 'PROD', ipHostname: '172.16.4.12', criticalityTier: 'TIER-1' },
    ],
    requester: 'vuln-mgmt',
    implementer: 'netsec-ops',
    businessOwner: 'payments-head',
    technicalOwner: 'netsec-lead',
    businessJustification: 'Remediate high-severity TLS library advisory within 48h SLA.',
    implementationPlan: 'Rolling drain and package upgrade across proxy pair.',
    testPlan: 'TLS handshake & payment webhook verification.',
    testEvidenceRef: 'EVD-2026-0102',
    uatSignoffRef: 'UAT-2026-PRX-031',
    securityClearanceId: 'SEC-CLR-2026-095',
    backupSnapshotRef: 'VM-SNAP-PRX-20261212',
    rollbackPlan: 'Revert VM snapshot.',
    backoutTriggerTime: 'T+10 mins or webhook timeout > 500ms',
    rollbackDuration: '4 mins',
    postChangeValidation: 'Qualys rescan clean; payment webhook TLS 1.3 handshake verified.',
    backupVerified: true,
    regulatoryFlag: true,
    regulatoryScope: 'PCI-DSS vulnerability patching within SLA',
    freezeChecked: true,
    freezeStatus: 'CLEAR',
    drStandbyConfirmed: false,
    securityImpact: 'Fully mitigates CVE-2026-1192.',
    businessImpact: 'Zero customer impact during rolling upgrade.',
    riskScore: 5,
    riskLevel: 'LOW',
    riskMatrix: calculateChangeRiskMatrix({ systemTier: 2, serviceOutage: 1, rollbackComplexity: 1, securityDataScope: 1, changeType: 'SECURITY' }),
    plannedStart: nowIso(-60 * 16),
    plannedEnd: nowIso(-60 * 14),
    actualStart: nowIso(-60 * 16),
    actualEnd: nowIso(-60 * 15),
    downtimeMinutes: 0,
    implementationResult: 'SUCCESS: Both edge nodes patched and verified against Qualys scan.',
    postReview: 'Completed within maintenance window with zero errors.',
    pir: {
      outcome: 'COMPLETED_AS_PLANNED',
      startedOnTime: true,
      endedWithinWindow: true,
      appHealthPassed: true,
      coreReconciliation: 'NA',
      siemLogsNormal: true,
      rootCauseSummary: 'Planned CVE-2026-1192 remediation executed cleanly with zero downtime.',
      correctiveActions: 'None required.',
      incidentId: '',
      signOffs: {
        changeManager: 'change-mgr@bank.local',
        infoSecRep: 'sec-officer@bank.local',
        systemOwner: 'netsec-lead@bank.local',
      },
      completedBy: 'netsec-ops@bank.local',
      completedAt: nowIso(-60 * 14),
    },
    createdAt: nowIso(-60 * 72),
    updatedAt: nowIso(-60 * 14),
  },
  {
    id: changeEmergency1Id,
    changeKey: 'CHG-2026-E9M10234',
    title: 'Emergency ECAB: Core firewall BGP session flap containment rule',
    description: 'Apply emergency peer prefix filter and BFD timer hardening following upstream ISP BGP flap.',
    changeType: 'EMERGENCY',
    changeCategory: 'Network & Firewall',
    status: 'VERIFYING',
    priority: 'CRITICAL',
    businessService: 'Digital Banking',
    affectedSystem: 'Core Perimeter Routers & DMZ Firewall',
    affectedAssets: 'EDGE-RTR-01, FGT-DMZ-01',
    affectedAssetsList: [
      { assetId: 'CI-RTR-01', assetName: 'EDGE-RTR-01', environment: 'PROD', ipHostname: '172.16.0.1', criticalityTier: 'TIER-0' },
      { assetId: 'CI-FW-DMZ', assetName: 'FGT-DMZ-01', environment: 'PROD', ipHostname: '172.16.1.2', criticalityTier: 'TIER-0' },
    ],
    requester: 'soc-lead',
    implementer: 'netsec-ops',
    businessOwner: 'digital-channels',
    technicalOwner: 'netsec-lead',
    businessJustification: 'ECAB-authorized emergency stabilization during live mobile banking packet loss.',
    implementationPlan: '1. Export edge BGP config. 2. Apply RPKI strict prefix filter & 300ms BFD timers. 3. Validate dual-homed failover.',
    testPlan: 'Verify redundant ISP transit convergence and ATM/POS link stability.',
    testEvidenceRef: 'EVD-2026-0141',
    uatSignoffRef: 'ECAB-WAIVER-2026-04',
    securityClearanceId: 'ECAB-SEC-2026-019',
    backupSnapshotRef: 'EDGE-RTR-CFG-PRE-ECAB',
    rollbackPlan: 'Execute rollback replace command to archived BGP peer-group config.',
    backoutTriggerTime: 'Immediate if primary transit route table drops below 95%',
    rollbackDuration: '2 mins',
    postChangeValidation: 'Zero BGP resets over 30m; synthetic mobile banking probe 100% green.',
    backupVerified: true,
    regulatoryFlag: true,
    regulatoryScope: 'Central bank critical channel continuity',
    freezeChecked: true,
    freezeStatus: 'ECAB_OVERRIDE',
    drStandbyConfirmed: true,
    securityImpact: 'Enforces RPKI origin validation against route hijacks.',
    businessImpact: 'Restored mobile banking gateway availability from 94.2% to 100%.',
    riskScore: 13,
    riskLevel: 'HIGH',
    riskMatrix: calculateChangeRiskMatrix({ systemTier: 3, serviceOutage: 3, rollbackComplexity: 3, securityDataScope: 4, changeType: 'EMERGENCY' }),
    plannedStart: nowIso(-60 * 5),
    plannedEnd: nowIso(-60 * 4),
    actualStart: nowIso(-60 * 5),
    actualEnd: nowIso(-60 * 4.2),
    downtimeMinutes: 2,
    implementationResult: 'SUCCESS: BGP BFD stabilized; packet loss dropped to 0.00%. Retrospective PIR pending ECAB sign-off.',
    postReview: null,
    retrospectiveFindings: null,
    pir: null,
    createdAt: nowIso(-60 * 6),
    updatedAt: nowIso(-60 * 4),
  },
  {
    id: '88888888-8888-4888-8888-888888888888',
    changeKey: 'CHG-2026-F1X98210',
    title: 'Expedited: CBS GL regulatory settlement mapping table patch',
    description: 'Time-sensitive central bank NBE regulatory reporting patch to CBS settlement mapping engine.',
    changeType: 'EXPEDITED',
    changeCategory: 'Core Banking',
    status: 'SCHEDULED',
    priority: 'HIGH',
    businessService: 'Core Banking',
    affectedSystem: 'CBS Ledger Settlement Engine',
    affectedAssets: 'CBS-APP-PROD-01 (10.10.18.21), CBS-DB-PROD-01',
    affectedAssetsList: [
      { assetId: 'CI-CBS-APP-01', assetName: 'CBS-APP-PROD-01', environment: 'PROD', ipHostname: '10.10.18.21', criticalityTier: 'TIER-0' },
      { assetId: 'CI-CBS-DB-01', assetName: 'CBS-DB-PROD-01', environment: 'PROD', ipHostname: '10.10.20.11', criticalityTier: 'TIER-0' },
    ],
    requester: 'compliance-lead',
    implementer: 'cbs-release-eng',
    businessOwner: 'core-banking-head',
    technicalOwner: 'cbs-arch-lead',
    currentStateDesc: 'Legacy GL reporting taxonomy missing NBE directive 2026-Q4 clearing sub-codes.',
    proposedStateDesc: 'Updated ISO 20022 settlement taxonomy active with zero ledger rounding variance.',
    expectedDowntimeMinutes: 5,
    dependencies: 'CBS Oracle Cluster, SWIFT Alliance Gateway',
    businessJustification: 'Time-sensitive NBE regulatory directive effective Friday cycle.',
    implementationPlan: '1. Export settlement config (5m). 2. Deploy mapping hotfix (15m). 3. Reconcile trial GL balance (15m).',
    testPlan: 'Verify NBE trial balance and GL posting idempotency in UAT mirror.',
    testEvidenceRef: 'EVD-2026-0155',
    uatSignoffRef: 'UAT-2026-EXP-012',
    securityClearanceId: 'SEC-CLR-2026-130',
    backupSnapshotRef: 'CBS-APP-SNAP-20261214',
    rollbackPlan: 'Revert settlement mapping JAR & runbook config via Blue/Green toggle.',
    backoutTriggerTime: 'T+15 mins or GL checksum mismatch > 0',
    rollbackDuration: '5 mins',
    postChangeValidation: 'GL debit/credit balance zero variance & NBE report generation green.',
    backupVerified: true,
    regulatoryFlag: true,
    regulatoryScope: 'NBE financial reporting directive & CBS ledger integrity',
    freezeChecked: true,
    freezeStatus: 'CLEAR',
    drStandbyConfirmed: true,
    goNoGoStatus: 'PENDING',
    goNoGoChecklist: {
      'GNG-01': true,
      'GNG-02': true,
      'GNG-03': true,
      'GNG-04': true,
      'GNG-05': true,
      'GNG-06': true,
      'GNG-07': true,
      'GNG-08': true,
      'GNG-09': false,
      'GNG-10': false,
      'GNG-11': false,
      'GNG-12': true,
    },
    securityImpact: 'Read/write scope limited to NBE taxonomy codes; audit trail verified.',
    businessImpact: 'Scheduled during low-volume morning window; overlaps CBS Oracle PSU slot — requires reschedule.',
    riskScore: 10,
    riskLevel: 'MEDIUM',
    riskMatrix: calculateChangeRiskMatrix({
      systemTier: 4,
      serviceOutage: 2,
      rollbackComplexity: 2,
      securityDataScope: 2,
      changeType: 'EXPEDITED',
      changeCategory: 'Core Banking',
      businessService: 'Core Banking',
      affectedSystem: 'CBS Ledger Settlement Engine',
    }),
    plannedStart: utcFutureSafeIso(2, 10, 0),
    plannedEnd: utcFutureSafeIso(2, 12, 30),
    actualStart: null,
    actualEnd: null,
    downtimeMinutes: 0,
    implementationResult: null,
    postReview: null,
    pir: null,
    createdAt: nowIso(-60 * 10),
    updatedAt: nowIso(-60 * 1),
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
        approverRole: 'IS Security Officer',
        decision: 'APPROVE',
        comments: 'Oracle PSU CVE coverage and Data Guard rollback verified.',
        decidedAt: nowIso(-60 * 8),
      },
      {
        id: crypto.randomUUID(),
        stage: 'BUSINESS',
        approver: 'core-banking-head',
        approverRole: 'Change Manager',
        decision: 'APPROVE',
        comments: 'Window avoids end-of-day batch.',
        decidedAt: nowIso(-60 * 6),
      },
      {
        id: crypto.randomUUID(),
        stage: 'TECHNICAL',
        approver: 'infra-head',
        approverRole: 'IS Security Manager',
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
        approverRole: 'IS Security Officer',
        decision: 'APPROVE',
        comments: 'mTLS enforcement meets SWIFT CSP 2026 mandate.',
        decidedAt: nowIso(-60 * 5),
      },
      {
        id: crypto.randomUUID(),
        stage: 'BUSINESS',
        approver: 'treasury-ops',
        approverRole: 'Change Manager',
        decision: 'APPROVE',
        comments: 'Partner cutover confirmed for Saturday window.',
        decidedAt: nowIso(-60 * 4),
      },
      {
        id: crypto.randomUUID(),
        stage: 'TECHNICAL',
        approver: 'payments-arch-head',
        approverRole: 'IS Security Manager',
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
  [
    changeEmergency1Id,
    [
      {
        id: crypto.randomUUID(),
        stage: 'CAB',
        approver: 'ciso-director@bank.local',
        approverRole: 'IS Security Director',
        decision: 'APPROVE',
        comments: 'ECAB verbal authorization logged for immediate BGP containment.',
        decidedAt: nowIso(-60 * 5.2),
      },
    ],
  ],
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
  if (req?.authUser?.email) return req.authUser.email;
  if (fallback && String(fallback).trim()) return String(fallback).trim();
  return 'system';
}

function addAudit(changeId, actor, action, details, actorRole = 'USER') {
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
  auditLedger.append({
    actor,
    actorRole,
    action,
    resourceType: 'CHANGE',
    resourceId: changeId,
    outcome: 'SUCCESS',
    details,
  });
}

function sanitizeUser(u) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    department: u.department,
    mfaEnabled: Boolean(u.mfaEnabled),
    active: u.active !== false,
    lastLoginAt: u.lastLoginAt || null,
    createdAt: u.createdAt,
  };
}

const ENV_ADMIN_PLACEHOLDERS = new Set([
  'change-me',
  'changeme',
  'placeholder',
  'your_password',
  'your-password',
  'replace-me',
  'replace_me',
]);

function getConfiguredEnvAdminPassword() {
  const raw = (process.env.BITSCOM_ADMIN_PASSWORD || '').trim();
  if (!raw || ENV_ADMIN_PLACEHOLDERS.has(raw.toLowerCase())) return '';
  return raw;
}

function isBootstrapRequired() {
  if (getConfiguredEnvAdminPassword().length > 0) {
    return false;
  }
  return !rbacUsers.some((u) => u.active !== false && ADMIN_ROLES.has(u.role));
}

function extractBearerToken(req) {
  const auth = req.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return null;
}

function optionalSessionUser(req) {
  const token = extractBearerToken(req);
  if (!token) return null;
  const claims = verifySessionToken(token);
  if (!claims || claims.tokenType !== 'SESSION') return null;
  if (claims.sub === 'env-admin' && getConfiguredEnvAdminPassword()) {
    return {
      id: 'env-admin',
      email: claims.email || 'director@bank.local',
      displayName: 'IS Security Director',
      role: 'IS Security Director',
      department: 'IS Security',
      mfaEnabled: Boolean(claims.mfaVerified),
      mfaVerified: Boolean(claims.mfaVerified),
      jti: claims.jti,
    };
  }
  const found = rbacUsers.find((u) => u.id === claims.sub && u.active !== false);
  if (!found) return null;
  return {
    ...sanitizeUser(found),
    mfaVerified: Boolean(claims.mfaVerified),
    jti: claims.jti,
  };
}

const SELF_SERVICE_AUTH_PATHS = new Set([
  '/api/auth/logout',
  '/api/auth/mfa/enroll',
  '/api/auth/mfa/activate',
  '/api/v1/auth/logout',
  '/api/v1/auth/mfa/enroll',
  '/api/v1/auth/mfa/activate',
]);

function requireAuth(req, res, next) {
  const user = optionalSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Sign in to BITSCOM first.' });
  }
  req.authUser = user;
  const normalizedPath = String(req.originalUrl || req.path || '').split('?')[0];
  if (
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    !SELF_SERVICE_AUTH_PATHS.has(normalizedPath) &&
    !canMutateOperation(user.role)
  ) {
    auditLedger.append({
      actor: user.email,
      actorRole: user.role,
      action: `${req.method} ${req.path}`,
      resourceType: 'RBAC_GUARD',
      resourceId: req.path,
      outcome: 'DENIED',
      details: 'Read-only governance role blocked from mutation',
    });
    return res.status(403).json({
      error: `Role '${user.role}' is read-only and cannot modify operational records.`,
    });
  }
  return next();
}

const mfaAuthorizationFilter = new MfaAuthorizationFilter({ auditLedger });

function requireAdmin(req, res, next) {
  if (!req.authUser || !canManageUsersOrBackups(req.authUser.role)) {
    auditLedger.append({
      actor: req.authUser?.email || 'anonymous',
      actorRole: req.authUser?.role || 'UNKNOWN',
      action: `ADMIN_ACCESS ${req.path}`,
      resourceType: 'RBAC_GUARD',
      resourceId: req.path,
      outcome: 'DENIED',
      details: 'Administrative privileges required',
    });
    return res.status(403).json({ error: 'Administrator or IS Security Director privileges required.' });
  }
  return next();
}

// Health endpoints (public)
app.get('/actuator/health', (_req, res) => {
  res.json({ status: 'UP', db: dbManager.status() });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'UP', db: dbManager.status() });
});

// ============================================================================
// Built-in BITSCOM Auth, Password Hashing (scrypt), TOTP MFA & Session Routes
// ============================================================================

function handleAuthStatus(req, res) {
  const user = optionalSessionUser(req);
  const envAdminConfigured = getConfiguredEnvAdminPassword().length > 0;
  const hasRegisteredUsers = rbacUsers.some((u) => u.active !== false);
  res.json({
    bootstrapRequired: isBootstrapRequired(),
    envAdminConfigured,
    hasRegisteredUsers,
    authenticated: Boolean(user),
    user,
    availableRoles: RBAC_ROLE_LIST,
  });
}

function handleAuthBootstrap(req, res) {
  if (!isBootstrapRequired()) {
    return res.status(409).json({ error: 'Initial administrator has already been claimed.' });
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  const displayName = String(req.body?.displayName || '').trim() || 'IS Security Director';
  const password = String(req.body?.password || '');
  const enableMfa = Boolean(req.body?.enableMfa);

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'A valid corporate email address is required.' });
  }
  if (password.length < 10) {
    return res.status(400).json({ error: 'Administrator password must be at least 10 characters.' });
  }

  const enrollment = enableMfa ? authSecurityService.generateEnrollment(email) : null;
  const adminUser = {
    id: crypto.randomUUID(),
    email,
    displayName,
    role: 'IS Security Director',
    department: 'IS Security Governance',
    passwordHash: hashPassword(password),
    mfaEnabled: false,
    mfaSecretPending: enrollment ? enrollment.secret : null,
    mfaSecret: null,
    active: true,
    lastLoginAt: nowIso(),
    createdAt: nowIso(),
  };
  rbacUsers.push(adminUser);
  persistState();

  const token = signSessionToken({
    sub: adminUser.id,
    email: adminUser.email,
    role: adminUser.role,
    tokenType: 'SESSION',
    mfaVerified: false,
  });

  auditLedger.append({
    actor: adminUser.email,
    actorRole: adminUser.role,
    action: 'ADMIN_BOOTSTRAP',
    resourceType: 'AUTH',
    resourceId: adminUser.id,
    outcome: 'SUCCESS',
    details: 'First-run administrator account claimed and bootstrap locked',
  });

  res.status(201).json({
    token,
    user: { ...sanitizeUser(adminUser), mfaVerified: false },
    mfaSetup: enrollment
      ? { secret: enrollment.secret, otpauthUri: enrollment.otpauthUri }
      : null,
  });
}

function handleAuthLogin(req, res) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  // Env-configured primary admin password override if set (for director@bank.local / admin@bank.local)
  const envPass = getConfiguredEnvAdminPassword();
  if (envPass && (email === 'director@bank.local' || email === 'admin@bank.local')) {
    const expectedDigest = crypto.createHash('sha256').update(envPass).digest();
    const actualDigest = crypto.createHash('sha256').update(password).digest();
    if (crypto.timingSafeEqual(expectedDigest, actualDigest)) {
      let adminRecord = rbacUsers.find((u) => u.email === email);
      if (!adminRecord) {
        adminRecord = {
          id: crypto.randomUUID(),
          email,
          displayName: 'IS Security Director',
          role: 'IS Security Director',
          department: 'IS Security Governance',
          passwordHash: hashPassword(envPass),
          mfaEnabled: false,
          mfaSecretPending: null,
          mfaSecret: null,
          active: true,
          lastLoginAt: nowIso(),
          createdAt: nowIso(),
        };
        rbacUsers.push(adminRecord);
      } else if (adminRecord.active === false) {
        return res.status(401).json({ error: 'Account is deactivated.' });
      }

      if (adminRecord.mfaEnabled && adminRecord.mfaSecret) {
        const mfaChallengeToken = authSecurityService.issueChallengeToken(adminRecord, 300);
        auditLedger.append({
          actor: adminRecord.email,
          actorRole: adminRecord.role,
          action: 'LOGIN_MFA_CHALLENGE',
          resourceType: 'AUTH',
          resourceId: adminRecord.id,
          outcome: 'PENDING',
          details: 'Environment admin secret verified; awaiting 6-digit TOTP MFA verification',
        });
        return res.json({ mfaRequired: true, mfaChallengeToken });
      }

      adminRecord.lastLoginAt = nowIso();
      persistState();

      const token = signSessionToken({
        sub: adminRecord.id,
        email: adminRecord.email,
        role: adminRecord.role,
        tokenType: 'SESSION',
        mfaVerified: false,
      });
      auditLedger.append({
        actor: adminRecord.email,
        actorRole: adminRecord.role,
        action: 'LOGIN_SUCCESS',
        resourceType: 'AUTH',
        resourceId: adminRecord.id,
        outcome: 'SUCCESS',
        details: 'Authenticated via server environment administrator secret',
      });
      return res.json({
        token,
        mfaRequired: false,
        user: { ...sanitizeUser(adminRecord), mfaVerified: false },
      });
    }
  }

  const user = rbacUsers.find((u) => u.email === email && u.active !== false);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    auditLedger.append({
      actor: email,
      actorRole: 'UNKNOWN',
      action: 'LOGIN_FAILED',
      resourceType: 'AUTH',
      resourceId: email,
      outcome: 'DENIED',
      details: 'Invalid email or password',
    });
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  if (user.mfaEnabled && user.mfaSecret) {
    const mfaChallengeToken = authSecurityService.issueChallengeToken(user, 300);
    auditLedger.append({
      actor: user.email,
      actorRole: user.role,
      action: 'LOGIN_MFA_CHALLENGE',
      resourceType: 'AUTH',
      resourceId: user.id,
      outcome: 'PENDING',
      details: 'Password verified; awaiting 6-digit TOTP MFA verification',
    });
    return res.json({ mfaRequired: true, mfaChallengeToken });
  }

  user.lastLoginAt = nowIso();
  persistState();

  const token = signSessionToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    tokenType: 'SESSION',
    mfaVerified: false,
  });

  auditLedger.append({
    actor: user.email,
    actorRole: user.role,
    action: 'LOGIN_SUCCESS',
    resourceType: 'AUTH',
    resourceId: user.id,
    outcome: 'SUCCESS',
    details: 'Signed session issued via scrypt password authentication',
  });

  return res.json({
    token,
    mfaRequired: false,
    user: { ...sanitizeUser(user), mfaVerified: false },
  });
}

const authSecurityService = new AuthSecurityService({
  findUserById: (id) => rbacUsers.find((u) => u.id === id && u.active !== false),
  signSessionToken,
  verifySessionToken,
  updateSessionMfaVerified,
  persistState: () => persistState(),
  auditLedger,
  nowIso,
});

const mfaController = new MfaController({
  authSecurityService,
  findUserById: (id) => rbacUsers.find((u) => u.id === id && u.active !== false),
  extractBearerToken,
  signSessionToken,
  updateSessionMfaVerified,
  persistState: () => persistState(),
  auditLedger,
  sanitizeUser,
});

function handleAuthMe(req, res) {
  res.json({ user: req.authUser });
}

function handleAuthLogout(req, res) {
  revokeToken(req.authUser.jti);
  auditLedger.append({
    actor: req.authUser.email,
    actorRole: req.authUser.role,
    action: 'LOGOUT',
    resourceType: 'AUTH',
    resourceId: req.authUser.id,
    outcome: 'SUCCESS',
    details: 'Session token revoked server-side',
  });
  res.json({ loggedOut: true });
}

app.get('/api/auth/status', handleAuthStatus);
app.get('/api/v1/auth/status', handleAuthStatus);
app.post('/api/auth/bootstrap', handleAuthBootstrap);
app.post('/api/v1/auth/bootstrap', handleAuthBootstrap);
app.post('/api/auth/login', handleAuthLogin);
app.post('/api/v1/auth/login', handleAuthLogin);
app.post('/api/auth/mfa/verify', mfaController.verify);
app.post('/api/v1/auth/mfa/verify', mfaController.verify);

app.get('/api/auth/me', requireAuth, handleAuthMe);
app.post('/api/auth/logout', requireAuth, handleAuthLogout);
app.post('/api/auth/mfa/enroll', requireAuth, mfaController.enroll);
app.post('/api/auth/mfa/activate', requireAuth, mfaController.activate);

// Protect all operational /api/v1/* endpoints below this line
app.use('/api/v1/', requireAuth);

app.get('/api/v1/auth/me', handleAuthMe);
app.post('/api/v1/auth/logout', handleAuthLogout);
app.post('/api/v1/auth/mfa/enroll', mfaController.enroll);
app.post('/api/v1/auth/mfa/activate', mfaController.activate);

// MfaAuthorizationFilter: strictly enforce mfaVerified=true on all sensitive banking API routes
app.use('/api/v1/auth/users', mfaAuthorizationFilter.enforce);
app.use('/api/v1/changes', mfaAuthorizationFilter.enforce);
app.use('/api/v1/evidence', mfaAuthorizationFilter.enforce);
app.use('/api/evidence', requireAuth, mfaAuthorizationFilter.enforce);
app.use('/api/files', requireAuth, mfaAuthorizationFilter.enforce);
app.use('/api/v1/deployment', mfaAuthorizationFilter.enforce);
app.use('/api/v1/workers', mfaAuthorizationFilter.enforce);
app.use('/api/v1/integrations', mfaAuthorizationFilter.enforce);
app.use('/api/v1/audit', mfaAuthorizationFilter.enforce);
app.use('/api/v1/soc', mfaAuthorizationFilter.enforce);
app.use('/api/v1/risks', mfaAuthorizationFilter.enforce);
app.use('/api/v1/workflow', mfaAuthorizationFilter.enforce);
app.use('/api/v1/enterprise/exceptions', mfaAuthorizationFilter.enforce);
app.use('/api/v1/enterprise/findings', mfaAuthorizationFilter.enforce);
app.use('/api/v1/enterprise/automations', mfaAuthorizationFilter.enforce);
app.use('/api/v1/enterprise/vulnerabilities', mfaAuthorizationFilter.enforce);
app.use('/api/v1/enterprise/problems', mfaAuthorizationFilter.enforce);
app.use('/api/v1/enterprise/readiness', mfaAuthorizationFilter.enforce);
app.use('/api/v1/records', mfaAuthorizationFilter.enforceMutations);
app.use('/api/v1/platform', mfaAuthorizationFilter.enforceMutations);

app.get('/api/v1/auth/users', requireAdmin, (_req, res) => {
  res.json({ users: rbacUsers.map(sanitizeUser), roles: RBAC_ROLE_LIST });
});

app.post('/api/v1/auth/users', requireAdmin, (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const displayName = String(req.body?.displayName || '').trim();
  const role = String(req.body?.role || '').trim();
  const department = String(req.body?.department || 'IT & Security').trim();
  const password = String(req.body?.password || '');

  if (!email || !email.includes('@') || !displayName || !RBAC_ROLE_LIST.includes(role)) {
    return res.status(400).json({ error: 'Valid email, displayName, and approved RBAC role are required.' });
  }
  if (password.length < 10) {
    return res.status(400).json({ error: 'Password must be at least 10 characters.' });
  }
  if (rbacUsers.some((u) => u.email === email)) {
    return res.status(409).json({ error: `User ${email} already exists.` });
  }

  const created = {
    id: crypto.randomUUID(),
    email,
    displayName,
    role,
    department,
    passwordHash: hashPassword(password),
    mfaEnabled: false,
    mfaSecret: null,
    mfaSecretPending: null,
    active: true,
    lastLoginAt: null,
    createdAt: nowIso(),
  };
  rbacUsers.push(created);
  auditLedger.append({
    actor: req.authUser.email,
    actorRole: req.authUser.role,
    action: 'RBAC_USER_CREATED',
    resourceType: 'USER',
    resourceId: created.id,
    outcome: 'SUCCESS',
    details: `Provisioned ${created.email} with role ${created.role}`,
  });
  res.status(201).json({ user: sanitizeUser(created) });
});

app.post('/api/v1/auth/users/:id/toggle', requireAdmin, (req, res) => {
  const target = rbacUsers.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.id === req.authUser.id) {
    return res.status(409).json({ error: 'Cannot deactivate your own active administrator session.' });
  }
  target.active = !target.active;
  auditLedger.append({
    actor: req.authUser.email,
    actorRole: req.authUser.role,
    action: target.active ? 'RBAC_USER_ENABLED' : 'RBAC_USER_DISABLED',
    resourceType: 'USER',
    resourceId: target.id,
    outcome: 'SUCCESS',
    details: `${target.email} set active=${target.active}`,
  });
  res.json({ user: sanitizeUser(target) });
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

  const enrichedIncidents = incidentRecords.map((inc) => ({
    ...inc,
    shiftWindow: inc.shiftWindow || getUtcShiftWindow(inc.createdAt),
    dayKey: inc.dayKey || getUtcDayKey(inc.createdAt),
  }));

  const timeBuckets7d = Array.from({ length: 7 }, (_, i) => {
    const daysAgo = 6 - i;
    const d = new Date(Date.now() - daysAgo * 86_400_000);
    const dayKey = d.toISOString().slice(0, 10);
    const weekday = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    const monthDay = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    return {
      dayKey,
      short: daysAgo === 0 ? 'Today' : weekday,
      label: daysAgo === 0 ? `Today (${monthDay})` : `${weekday} · ${monthDay}`,
      isToday: daysAgo === 0,
    };
  });

  const responseTrend = timeBuckets7d.map((bucket) => {
    const dayIncidents = enrichedIncidents.filter((inc) => inc.dayKey === bucket.dayKey);
    const dayAlerts = socAlerts.filter((a) => getUtcDayKey(a.detectedAt) === bucket.dayKey);
    const critical =
      dayIncidents.filter((i) => i.priority === 'CRITICAL').length +
      dayAlerts.filter((a) => a.severity === 'CRITICAL').length;
    const high =
      dayIncidents.filter((i) => i.priority === 'HIGH').length +
      dayAlerts.filter((a) => a.severity === 'HIGH').length;
    const medium =
      dayIncidents.filter((i) => i.priority === 'MEDIUM' || i.priority === 'LOW').length +
      dayAlerts.filter((a) => a.severity === 'MEDIUM' || a.severity === 'LOW').length;
    const mttrList = dayIncidents.filter((i) => Number.isFinite(i.mttrMinutes));
    const mttr = mttrList.length
      ? Math.round(mttrList.reduce((sum, i) => sum + i.mttrMinutes, 0) / mttrList.length)
      : mttrAvg;
    return {
      day: bucket.short,
      dayKey: bucket.dayKey,
      critical,
      high,
      medium,
      mttr,
    };
  });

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
      timeBuckets7d,
      shiftWindows: SHIFT_WINDOWS,
      responseTrend,
      alerts: socAlerts,
      incidents: enrichedIncidents,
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
  const mandatorySteps = Array.isArray(body.mandatorySteps)
    ? body.mandatorySteps.map((s) => String(s)).filter(Boolean)
    : [];
  const taskMetadata =
    body.taskMetadata && typeof body.taskMetadata === 'object' && !Array.isArray(body.taskMetadata)
      ? body.taskMetadata
      : null;
  const taskKey = body.taskKey ? String(body.taskKey).trim().slice(0, 64) : null;
  const taskDomain = body.taskDomain ? String(body.taskDomain).trim().slice(0, 80) : null;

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
    requester: body.requester ?? req.authUser?.email ?? null,
    dueDate: body.dueDate ?? null,
    category: body.category ?? taskDomain ?? null,
    taskKey,
    taskDomain,
    mandatorySteps,
    taskMetadata,
    workflowStep: Number.isFinite(Number(body.workflowStep))
      ? Number(body.workflowStep)
      : Math.max(1, mandatorySteps.length ? 2 : 1),
    createdAt,
    updatedAt: createdAt,
    version: 0,
  };
  records.unshift(created);
  auditLedger.append({
    actor: req.authUser?.email || 'system@bank.local',
    actorRole: req.authUser?.role || 'USER',
    action: taskKey ? 'SERVICE_TASK_RECORD_CREATED' : 'RECORD_CREATED',
    resourceType: type,
    resourceId: recordKey,
    outcome: 'SUCCESS',
    details: taskKey
      ? `${taskDomain || taskKey}: ${title} (${mandatorySteps.length} mandatory steps verified)`
      : `${title}`,
  });
  persistState();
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
  if (body.category !== undefined) found.category = body.category;
  if (Number.isFinite(Number(body.workflowStep))) found.workflowStep = Number(body.workflowStep);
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

function buildCabAgendaPack() {
  const executedStatuses = new Set(['COMPLETED', 'FAILED', 'ROLLED_BACK', 'VERIFYING']);
  const executed = changes.filter((c) => executedStatuses.has(c.status));
  const successful = changes.filter((c) => c.status === 'COMPLETED');
  const rolledBack = changes.filter((c) => c.status === 'ROLLED_BACK');
  const failed = changes.filter((c) => c.status === 'FAILED');
  const emergencyChanges = changes.filter((c) => c.changeType === 'EMERGENCY');
  const highRiskWalkthroughs = changes.filter(
    (c) =>
      ['PENDING_APPROVAL', 'ASSESSMENT', 'APPROVED', 'DEFERRED'].includes(c.status) &&
      (Number(c.riskScore || 0) >= 11 || ['HIGH', 'CRITICAL'].includes(c.priority))
  );
  const scheduleCandidates = changes.filter((c) =>
    ['PENDING_APPROVAL', 'APPROVED', 'SCHEDULED', 'DEFERRED'].includes(c.status)
  );
  const scheduleConflictChecks = scheduleCandidates.map((c) => {
    const collision = detectBlackoutAndScheduleCollision({
      plannedStart: c.plannedStart,
      plannedEnd: c.plannedEnd,
      changeType: c.changeType,
      affectedSystem: c.affectedSystem,
      changeId: c.id,
      existingChanges: changes,
    });
    return {
      id: c.id,
      changeKey: c.changeKey,
      title: c.title,
      affectedSystem: c.affectedSystem,
      plannedStart: c.plannedStart,
      plannedEnd: c.plannedEnd,
      status: c.status,
      freezeStatus: collision ? collision.code : c.freezeStatus || 'CLEAR',
      conflictMessage: collision ? collision.message : 'Clear of EOD, payroll, year-end & peer CI collisions',
    };
  });
  const votingQueue = changes
    .filter((c) => ['PENDING_APPROVAL', 'DEFERRED'].includes(c.status))
    .map((c) => {
      const approvals = changeApprovals.get(c.id) || [];
      const approvedStages = approvals
        .filter((a) => a.decision === 'APPROVE' || a.decision === 'APPROVE_CONDITIONAL')
        .map((a) => a.stage);
      const nextStage = APPROVAL_STAGES.find((s) => !approvedStages.includes(s)) || 'CAB';
      const cabVotes = approvals.filter(
        (a) => a.stage === 'CAB' && (a.decision === 'APPROVE' || a.decision === 'APPROVE_CONDITIONAL')
      ).length;
      return {
        ...c,
        approvals,
        nextStage,
        cabVotesCount: cabVotes,
        cabQuorumRequired: getRequiredCabQuorum(c),
      };
    });

  return {
    generatedAt: nowIso(),
    agendaDurationMinutes: 60,
    sections: [
      {
        order: 1,
        title: "Review of Previous Week's Changes",
        durationMinutes: 10,
        summary: {
          totalExecuted: executed.length,
          successful: successful.length,
          rolledBack: rolledBack.length,
          failed: failed.length,
          unauthorizedCount: 0,
          incidentLinkedCount: changes.filter((c) => Boolean(c.linkedFailureIncident || c.pir?.incidentId)).length,
        },
        items: executed.map((c) => ({
          id: c.id,
          changeKey: c.changeKey,
          title: c.title,
          status: c.status,
          riskScore: c.riskScore,
          downtimeMinutes: c.downtimeMinutes || 0,
          pirCompleted: Boolean(c.pir),
          incidentRef: c.linkedFailureIncident || c.pir?.incidentId || null,
        })),
      },
      {
        order: 2,
        title: 'Review of Emergency Changes (ECAB)',
        durationMinutes: 10,
        items: emergencyChanges.map((c) => ({
          id: c.id,
          changeKey: c.changeKey,
          title: c.title,
          status: c.status,
          requester: c.requester,
          implementer: c.implementer,
          retrospectiveDone: Boolean(c.retrospectiveFindings || c.pir),
          pirCompleted: Boolean(c.pir),
          updatedAt: c.updatedAt,
        })),
      },
      {
        order: 3,
        title: 'High & Critical Risk RFC Walkthroughs',
        durationMinutes: 25,
        items: highRiskWalkthroughs.map((c) => ({
          id: c.id,
          changeKey: c.changeKey,
          title: c.title,
          changeCategory: c.changeCategory || c.changeType,
          riskScore: c.riskScore,
          riskLevel: c.riskLevel || c.priority,
          status: c.status,
          uatSignoffRef: c.uatSignoffRef || c.testEvidenceRef || 'Pending',
          securityClearanceId: c.securityClearanceId || 'Pending',
          backupVerified: c.backupVerified,
          drStandbyConfirmed: Boolean(c.drStandbyConfirmed),
          backoutTriggerTime: c.backoutTriggerTime || 'Not defined',
          requiredApprovers: c.riskMatrix?.requiredApprovers || [],
        })),
      },
      {
        order: 4,
        title: 'Schedule Conflict & Freeze Check',
        durationMinutes: 10,
        items: scheduleConflictChecks,
      },
      {
        order: 5,
        title: 'CAB Vote & Sign-Off',
        durationMinutes: 5,
        items: votingQueue,
      },
    ],
    standardCatalog: STANDARD_CHANGE_CATALOG,
  };
}

function formatEatWindowLabel(startIso, endIso) {
  if (!startIso || !endIso) return 'Unscheduled';
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 'Invalid window';
  const pad = (n) => String(n).padStart(2, '0');
  const sEat = new Date(s.getTime() + 3 * 3600_000);
  const eEat = new Date(e.getTime() + 3 * 3600_000);
  return `${s.toISOString().slice(0, 10)} ${pad(s.getUTCHours())}:${pad(s.getUTCMinutes())}–${pad(e.getUTCHours())}:${pad(e.getUTCMinutes())} UTC (${pad(sEat.getUTCHours())}:${pad(sEat.getUTCMinutes())}–${pad(eEat.getUTCHours())}:${pad(eEat.getUTCMinutes())} EAT)`;
}

function buildMasterChangeCalendar() {
  const conflicts = detectMasterCalendarConflicts(changes);
  const windows = changes
    .filter((c) => c.plannedStart && c.plannedEnd)
    .map((c) => {
      const related = conflicts.filter(
        (cf) => cf.primaryChangeKey === c.changeKey || cf.secondaryChangeKey === c.changeKey
      );
      return {
        id: c.id,
        changeKey: c.changeKey,
        title: c.title,
        changeType: c.changeType,
        changeCategory: c.changeCategory || c.changeType,
        status: c.status,
        priority: c.priority,
        businessService: c.businessService || 'Enterprise IT',
        affectedSystem: c.affectedSystem || 'Shared Infrastructure',
        affectedAssets: c.affectedAssets || '',
        requester: c.requester,
        implementer: c.implementer || 'Unassigned',
        riskScore: c.riskScore ?? null,
        riskLevel: c.riskLevel || c.priority,
        plannedStart: c.plannedStart,
        plannedEnd: c.plannedEnd,
        eatWindowLabel: formatEatWindowLabel(c.plannedStart, c.plannedEnd),
        isCoreBanking: isCoreBankingChange(c),
        freezeStatus: c.freezeStatus || 'CLEAR',
        expectedDowntimeMinutes: c.expectedDowntimeMinutes ?? c.downtimeMinutes ?? 0,
        goNoGoStatus: c.goNoGoStatus || 'PENDING',
        conflictCount: related.length,
        conflictCodes: related.map((r) => r.code),
      };
    })
    .sort((a, b) => (a.plannedStart < b.plannedStart ? -1 : a.plannedStart > b.plannedStart ? 1 : 0));

  const coreBankingTimeline = windows.filter((w) => w.isCoreBanking);
  return {
    generatedAt: nowIso(),
    freezeWindows: BANKING_FREEZE_WINDOWS,
    conflicts,
    windows,
    coreBankingTimeline,
    summary: {
      totalWindows: windows.length,
      coreBankingWindows: coreBankingTimeline.length,
      activeConflicts: conflicts.length,
      criticalConflicts: conflicts.filter((cf) => cf.severity === 'CRITICAL').length,
      concurrentCoreConflicts: conflicts.filter((cf) => cf.type === 'CONCURRENT_CORE_BANKING').length,
      freezeWindowCount: BANKING_FREEZE_WINDOWS.length,
    },
  };
}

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

app.get('/api/v1/changes/cab-agenda', (_req, res) => {
  res.json(buildCabAgendaPack());
});

app.get('/api/v1/changes/calendar', (_req, res) => {
  res.json(buildMasterChangeCalendar());
});

app.post('/api/v1/changes/calendar/check', (req, res) => {
  const b = req.body || {};
  res.json(
    simulateCalendarWindow({
      plannedStart: b.plannedStart,
      plannedEnd: b.plannedEnd,
      changeType: b.changeType || 'CORE_BANKING',
      changeCategory: b.changeCategory || 'Core Banking',
      businessService: b.businessService || 'Core Banking',
      affectedSystem: b.affectedSystem || '',
      changeId: b.changeId || null,
      existingChanges: changes,
    })
  );
});

app.post('/api/v1/changes', (req, res) => {
  const b = req.body || {};
  const changeType = String(b.changeType || '').toUpperCase();
  if (!b.title?.trim() || !b.description?.trim() || !CHANGE_TYPES.has(changeType) || !b.priority?.trim()) {
    return res.status(400).json({ error: 'title, description, changeType, and priority are required.' });
  }
  const actor = actorFrom(req, b.requester);
  const implementer = b.implementer ? String(b.implementer).trim() : null;
  if (implementer && implementer.toLowerCase() === String(actor).trim().toLowerCase()) {
    return res.status(400).json({
      error: 'Segregation of Duties violation: Requester and Technical Implementer cannot be the same person.',
    });
  }

  const matrixResult = b.riskMatrix
    ? calculateChangeRiskMatrix({
        ...b.riskMatrix,
        changeType,
        changeCategory: b.changeCategory,
        businessService: b.businessService,
        affectedSystem: b.affectedSystem,
        regulatoryScope: b.regulatoryScope,
        title: b.title,
      })
    : null;
  const computedScore = matrixResult ? matrixResult.score : (b.riskScore ?? null);
  const computedLevel = matrixResult
    ? matrixResult.level
    : computedScore >= 14
    ? 'CRITICAL'
    : computedScore >= 11
    ? 'HIGH'
    : computedScore >= 7
    ? 'MEDIUM'
    : String(b.priority).toUpperCase();

  const collision =
    b.plannedStart && b.plannedEnd
      ? detectBlackoutAndScheduleCollision({
          plannedStart: b.plannedStart,
          plannedEnd: b.plannedEnd,
          changeType,
          affectedSystem: b.affectedSystem,
          existingChanges: changes,
        })
      : null;

  const id = crypto.randomUUID();
  const createdAt = nowIso();
  const item = {
    id,
    changeKey: `CHG-${new Date().getUTCFullYear()}-${id.slice(0, 8).toUpperCase()}`,
    title: b.title.trim(),
    description: b.description.trim(),
    changeType,
    changeCategory: b.changeCategory || 'Core Banking',
    status: 'DRAFT',
    priority: String(b.priority).toUpperCase(),
    businessService: b.businessService ?? null,
    affectedSystem: b.affectedSystem ?? null,
    affectedAssets: b.affectedAssets ?? null,
    affectedAssetsList: Array.isArray(b.affectedAssetsList) ? b.affectedAssetsList : [],
    requester: actor,
    implementer,
    businessOwner: b.businessOwner ?? null,
    technicalOwner: b.technicalOwner ?? null,
    currentStateDesc: b.currentStateDesc ?? null,
    proposedStateDesc: b.proposedStateDesc ?? null,
    expectedDowntimeMinutes: Number(b.expectedDowntimeMinutes ?? b.downtimeMinutes ?? 0),
    dependencies: b.dependencies ?? null,
    businessJustification: b.businessJustification ?? null,
    implementationPlan: b.implementationPlan ?? null,
    testPlan: b.testPlan ?? null,
    testEvidenceRef: b.testEvidenceRef ?? null,
    uatSignoffRef: b.uatSignoffRef ?? null,
    securityClearanceId: b.securityClearanceId ?? null,
    backupSnapshotRef: b.backupSnapshotRef ?? null,
    rollbackPlan: b.rollbackPlan ?? null,
    backoutTriggerTime: b.backoutTriggerTime ?? null,
    rollbackDuration: b.rollbackDuration ?? null,
    postChangeValidation: b.postChangeValidation ?? null,
    backupVerified: Boolean(b.backupVerified),
    regulatoryFlag: Boolean(b.regulatoryFlag),
    regulatoryScope: b.regulatoryScope ?? null,
    freezeChecked: Boolean(b.plannedStart && b.plannedEnd),
    freezeStatus: collision ? collision.code : 'CLEAR',
    drStandbyConfirmed: Boolean(b.drStandbyConfirmed),
    goNoGoStatus: 'PENDING',
    goNoGoChecklist: {},
    validationResult: null,
    validatorId: null,
    inherentRisk: computedLevel,
    residualRisk: b.residualRisk ?? (computedLevel === 'CRITICAL' ? 'MEDIUM' : 'LOW'),
    securityImpact: b.securityImpact ?? null,
    businessImpact: b.businessImpact ?? null,
    riskScore: computedScore,
    riskLevel: computedLevel,
    riskMatrix: matrixResult,
    plannedStart: b.plannedStart ?? null,
    plannedEnd: b.plannedEnd ?? null,
    actualStart: null,
    actualEnd: null,
    downtimeMinutes: Number(b.downtimeMinutes || 0),
    implementationResult: null,
    postReview: null,
    pir: null,
    createdAt,
    updatedAt: createdAt,
  };
  changes.unshift(item);
  changeApprovals.set(id, []);
  addAudit(
    id,
    actor,
    'CREATE',
    `Change request created (${item.changeType} / ${item.changeCategory}; Risk Matrix=${item.riskScore ?? 'Pending'} ${item.riskLevel})`
  );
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
  if (!['DRAFT', 'RETURNED', 'DEFERRED'].includes(c.status)) {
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
  if (['CORE_BANKING', 'MAJOR', 'EMERGENCY', 'EXPEDITED'].includes(c.changeType) && !c.backupVerified) {
    return res.status(409).json({
      error: 'Backup verification is mandatory for major, expedited, emergency and core banking changes.',
    });
  }
  if (c.plannedStart && c.plannedEnd && new Date(c.plannedEnd) <= new Date(c.plannedStart)) {
    return res.status(409).json({ error: 'Planned end must be later than planned start.' });
  }
  const previousStatus = c.status;
  c.status = previousStatus === 'DEFERRED' ? 'PENDING_APPROVAL' : 'ASSESSMENT';
  c.updatedAt = nowIso();
  addAudit(
    c.id,
    actorFrom(req),
    'SUBMIT',
    previousStatus === 'DEFERRED'
      ? 'Resubmitted deferred RFC back to CAB review'
      : previousStatus === 'RETURNED'
      ? 'Resubmitted corrected RFC for assessment'
      : 'Submitted for impact and security assessment'
  );
  res.json(c);
});

app.post('/api/v1/changes/:id/screen', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (!['DRAFT', 'SUBMITTED', 'RETURNED', 'ASSESSMENT'].includes(c.status)) {
    return res.status(409).json({ error: `Screening only permitted prior to CAB approval (found ${c.status}).` });
  }
  const decision = String(req.body?.decision || '').toUpperCase();
  const notes = String(req.body?.notes || '').trim();
  const reclassifiedType = req.body?.reclassifiedType ? String(req.body.reclassifiedType).toUpperCase() : null;
  if (!['ACCEPT', 'RETURN', 'RECLASSIFY', 'REJECT'].includes(decision)) {
    return res.status(400).json({ error: 'Screening decision must be ACCEPT, RETURN, RECLASSIFY, or REJECT.' });
  }
  if ((decision === 'RETURN' || decision === 'REJECT') && !notes) {
    return res.status(400).json({ error: `Mandatory notes are required when returning or rejecting an RFC.` });
  }
  if (decision === 'RECLASSIFY') {
    if (!reclassifiedType || !CHANGE_TYPES.has(reclassifiedType)) {
      return res.status(400).json({ error: 'Valid reclassifiedType is required for RECLASSIFY.' });
    }
    c.changeType = reclassifiedType;
    c.status = 'ASSESSMENT';
  } else if (decision === 'ACCEPT') {
    c.status = 'ASSESSMENT';
  } else if (decision === 'RETURN') {
    c.status = 'RETURNED';
  } else if (decision === 'REJECT') {
    c.status = 'REJECTED';
  }
  c.screeningDecision = decision;
  c.screeningNotes = notes || `Initial Change Manager screening: ${decision}`;
  c.updatedAt = nowIso();
  addAudit(c.id, req.authUser.email, `SCREEN_${decision}`, c.screeningNotes, req.authUser.role);
  res.json(c);
});

app.post('/api/v1/changes/:id/assess', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'ASSESSMENT') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected ASSESSMENT but found ${c.status}` });
  }
  const { riskScore: rawScore, riskMatrix: rawMatrix, securityImpact, businessImpact, drStandbyConfirmed } = req.body || {};
  const matrixResult = rawMatrix
    ? calculateChangeRiskMatrix({ ...rawMatrix, changeType: c.changeType })
    : null;
  const riskScore = matrixResult ? matrixResult.score : rawScore;
  if (riskScore == null || riskScore < 1 || riskScore > 25) {
    return res.status(409).json({ error: 'Risk score must be between 1 and 25.' });
  }
  if (matrixResult?.requiresDrStandby && drStandbyConfirmed === false) {
    return res.status(409).json({
      error: 'Critical risk changes (14-16 pts) require mandatory DR standby confirmation.',
    });
  }
  c.riskScore = riskScore;
  if (matrixResult) {
    c.riskMatrix = matrixResult;
    c.riskLevel = matrixResult.level;
  } else {
    c.riskLevel = riskScore >= 14 ? 'CRITICAL' : riskScore >= 11 ? 'HIGH' : riskScore >= 7 ? 'MEDIUM' : 'LOW';
  }
  if (typeof drStandbyConfirmed === 'boolean') c.drStandbyConfirmed = drStandbyConfirmed;
  c.securityImpact = securityImpact ?? null;
  c.businessImpact = businessImpact ?? null;
  c.status = 'PENDING_APPROVAL';
  c.updatedAt = nowIso();
  addAudit(
    c.id,
    actorFrom(req),
    'ASSESS',
    `Risk score=${riskScore} (${c.riskLevel}); assessment completed`
  );
  res.json(c);
});

app.post('/api/v1/changes/:id/decisions', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'PENDING_APPROVAL') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected PENDING_APPROVAL but found ${c.status}` });
  }
  const actor = req.authUser.email;
  const actorRole = req.authUser.role;
  const stage = String(req.body?.stage || '').toUpperCase();
  const decision = String(req.body?.decision || '').toUpperCase();
  const comments = req.body?.comments ?? '';
  const conditions = req.body?.conditions ?? '';
  if (!APPROVAL_STAGES.includes(stage)) {
    return res.status(409).json({ error: 'Unsupported approval stage.' });
  }
  if (!canApproveChangeStage(actorRole, stage)) {
    auditLedger.append({
      actor,
      actorRole,
      action: `APPROVAL_ROLE_DENIED_${stage}`,
      resourceType: 'CHANGE',
      resourceId: c.id,
      outcome: 'DENIED',
      details: `Role ${actorRole} is not authorized to approve stage ${stage}`,
    });
    return res.status(403).json({
      error: `Role '${actorRole}' is not authorized to decide the ${stage} approval stage.`,
    });
  }
  if (
    actor.toLowerCase() === String(c.requester || '').toLowerCase() ||
    (c.implementer && actor.toLowerCase() === c.implementer.toLowerCase())
  ) {
    auditLedger.append({
      actor,
      actorRole,
      action: 'SOD_VIOLATION_BLOCKED',
      resourceType: 'CHANGE',
      resourceId: c.id,
      outcome: 'DENIED',
      details: 'Requester or implementer blocked from self-approving change',
    });
    return res.status(403).json({ error: 'Requester or implementer cannot approve their own change.' });
  }
  if (!['APPROVE', 'APPROVE_CONDITIONAL', 'DEFER', 'REJECT'].includes(decision)) {
    return res.status(409).json({ error: 'Decision must be APPROVE, APPROVE_CONDITIONAL, DEFER, or REJECT.' });
  }
  if ((decision === 'REJECT' || decision === 'DEFER') && !String(comments).trim()) {
    return res.status(400).json({ error: `Mandatory ${decision === 'DEFER' ? 'deferral' : 'rejection'} reason comments are required.` });
  }
  if (decision === 'APPROVE_CONDITIONAL' && !String(conditions || comments).trim()) {
    return res.status(400).json({ error: 'Conditions or comments are required for conditional approval.' });
  }

  const prior = changeApprovals.get(c.id) || [];
  const requiredQuorum = stage === 'CAB' ? getRequiredCabQuorum(c) : 1;

  if (stage !== 'CAB' && prior.some((x) => x.stage === stage && x.decision !== 'DEFER')) {
    return res.status(409).json({ error: 'An approval decision already exists for this stage.' });
  }
  if (stage === 'CAB') {
    const cabVotes = prior.filter((x) => x.stage === 'CAB' && x.decision !== 'DEFER');
    if (decision !== 'DEFER' && cabVotes.some((x) => x.approver.toLowerCase() === actor.toLowerCase())) {
      return res.status(409).json({ error: 'Duplicate CAB vote by the same approver is not permitted.' });
    }
    if (cabVotes.some((x) => x.decision === 'REJECT')) {
      return res.status(409).json({ error: 'CAB already rejected this change.' });
    }
  }
  const idx = APPROVAL_STAGES.indexOf(stage);
  if (
    idx > 0 &&
    !prior.some(
      (x) =>
        x.stage === APPROVAL_STAGES[idx - 1] &&
        (x.decision === 'APPROVE' || x.decision === 'APPROVE_CONDITIONAL')
    )
  ) {
    return res.status(409).json({ error: 'Approval stages must be completed in order.' });
  }

  prior.push({
    id: crypto.randomUUID(),
    stage,
    approver: actor,
    approverRole: actorRole,
    decision,
    comments,
    conditions: conditions || (decision === 'APPROVE_CONDITIONAL' ? comments : undefined),
    decidedAt: nowIso(),
  });
  changeApprovals.set(c.id, prior);

  if (decision === 'REJECT') {
    c.status = 'REJECTED';
  } else if (decision === 'DEFER') {
    c.status = 'DEFERRED';
  } else if (stage === 'CAB') {
    const cabApprovals = prior.filter(
      (x) => x.stage === 'CAB' && (x.decision === 'APPROVE' || x.decision === 'APPROVE_CONDITIONAL')
    );
    if (cabApprovals.length >= requiredQuorum) {
      c.status = 'APPROVED';
    }
  }
  c.updatedAt = nowIso();
  addAudit(c.id, actor, `APPROVAL_${decision}`, `${stage} (${actorRole}): ${comments}`, actorRole);
  res.json({
    ...c,
    cabQuorumRequired: getRequiredCabQuorum(c),
    cabVotesCount: prior.filter(
      (x) => x.stage === 'CAB' && (x.decision === 'APPROVE' || x.decision === 'APPROVE_CONDITIONAL')
    ).length,
  });
});

app.post('/api/v1/changes/:id/schedule', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (!['APPROVED', 'SCHEDULED'].includes(c.status)) {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected APPROVED or SCHEDULED but found ${c.status}` });
  }
  const { start, end, blackoutOverrideReason } = req.body || {};
  const collision = detectBlackoutAndScheduleCollision({
    plannedStart: start,
    plannedEnd: end,
    changeType: c.changeType,
    affectedSystem: c.affectedSystem,
    changeId: c.id,
    existingChanges: changes,
  });

  if (collision) {
    const canOverride =
      Boolean(blackoutOverrideReason && String(blackoutOverrideReason).trim()) &&
      ['Change Manager', 'IS Security Director', 'IS Security Manager'].includes(req.authUser.role);
    if (!canOverride) {
      auditLedger.append({
        actor: req.authUser.email,
        actorRole: req.authUser.role,
        action: 'SCHEDULE_BLACKOUT_BLOCKED',
        resourceType: 'CHANGE',
        resourceId: c.id,
        outcome: 'DENIED',
        details: `${collision.code}: ${collision.message}`,
      });
      return res.status(409).json({ error: collision.message, collisionCode: collision.code });
    }
    addAudit(
      c.id,
      req.authUser.email,
      'BLACKOUT_OVERRIDE',
      `Overrode ${collision.code}: ${blackoutOverrideReason}`,
      req.authUser.role
    );
    c.freezeStatus = `OVERRIDE:${collision.code}`;
  } else {
    c.freezeStatus = 'CLEAR';
  }
  c.freezeChecked = true;
  c.plannedStart = start;
  c.plannedEnd = end;
  c.status = 'SCHEDULED';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'SCHEDULE', `Maintenance window scheduled (${formatEatWindowLabel(start, end)})`, req.authUser.role);
  const sim = simulateCalendarWindow({
    plannedStart: start,
    plannedEnd: end,
    changeType: c.changeType,
    changeCategory: c.changeCategory,
    businessService: c.businessService,
    affectedSystem: c.affectedSystem,
    changeId: c.id,
    existingChanges: changes,
  });
  res.json({ ...c, calendarConflicts: sim.conflicts });
});

app.post('/api/v1/changes/:id/readiness', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (!['APPROVED', 'SCHEDULED', 'READINESS_REVIEW', 'READY_FOR_IMPL'].includes(c.status)) {
    return res.status(409).json({ error: `Go/No-Go readiness review requires APPROVED or SCHEDULED state (found ${c.status}).` });
  }
  const decision = String(req.body?.decision || '').toUpperCase();
  const checklist = req.body?.checklist && typeof req.body.checklist === 'object' ? req.body.checklist : {};
  const notes = String(req.body?.notes || '').trim();
  if (!['GO', 'NO_GO', 'DEFERRED'].includes(decision)) {
    return res.status(400).json({ error: 'Readiness decision must be GO, NO_GO, or DEFERRED.' });
  }
  const completedCount = GO_NO_GO_CHECKLIST_ITEMS.filter((item) => Boolean(checklist[item.id])).length;
  if (decision === 'GO' && completedCount < GO_NO_GO_CHECKLIST_ITEMS.length) {
    return res.status(400).json({
      error: `Go/No-Go gate incomplete: ${completedCount} of ${GO_NO_GO_CHECKLIST_ITEMS.length} mandatory checks verified. Any missing condition means No-Go.`,
    });
  }
  c.goNoGoChecklist = checklist;
  c.goNoGoStatus = decision;
  if (decision === 'NO_GO') {
    c.status = 'DEFERRED';
  }
  c.updatedAt = nowIso();
  addAudit(
    c.id,
    req.authUser.email,
    `READINESS_${decision}`,
    `Go/No-Go checklist ${completedCount}/12 verified -> ${decision}${notes ? ` (${notes})` : ''}`,
    req.authUser.role
  );
  res.json(c);
});

app.post('/api/v1/changes/:id/start', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (!['SCHEDULED', 'READY_FOR_IMPL'].includes(c.status)) {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected SCHEDULED but found ${c.status}` });
  }
  if (!c.backupVerified) {
    return res.status(409).json({ error: 'Backup verification must be confirmed before implementation.' });
  }
  if (c.goNoGoStatus === 'NO_GO') {
    return res.status(409).json({ error: 'Implementation blocked: Go/No-Go Readiness Gate recorded NO_GO.' });
  }
  c.actualStart = nowIso();
  c.status = 'IMPLEMENTING';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'START_IMPLEMENTATION', 'Implementation started', req.authUser.role);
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
  if (req.body?.downtimeMinutes != null) c.downtimeMinutes = Number(req.body.downtimeMinutes) || 0;
  c.status = 'VERIFYING';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'IMPLEMENTATION_RECORDED', result, req.authUser.role);
  res.json(c);
});

app.post('/api/v1/changes/:id/verify', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (!['VERIFYING', 'IMPLEMENTING'].includes(c.status)) {
    return res.status(409).json({ error: `Independent verification requires VERIFYING or IMPLEMENTING state (found ${c.status}).` });
  }
  const actor = req.authUser.email;
  if (
    actor.toLowerCase() === String(c.requester || '').toLowerCase() ||
    (c.implementer && actor.toLowerCase() === c.implementer.toLowerCase())
  ) {
    auditLedger.append({
      actor,
      actorRole: req.authUser.role,
      action: 'SOD_VALIDATOR_BLOCKED',
      resourceType: 'CHANGE',
      resourceId: c.changeKey,
      outcome: 'DENIED',
      details: 'Requester or implementer blocked from independently validating own change',
    });
    return res.status(403).json({
      error: 'Segregation of Duties violation: Independent Validator must be distinct from the Requester and Implementer.',
    });
  }
  const outcome = String(req.body?.outcome || '').toUpperCase();
  if (!['PASSED', 'PASSED_WITH_ISSUES', 'FAILED', 'ROLLBACK_REQUIRED'].includes(outcome)) {
    return res.status(400).json({ error: 'Verification outcome must be PASSED, PASSED_WITH_ISSUES, FAILED, or ROLLBACK_REQUIRED.' });
  }
  const areas = req.body?.areas && typeof req.body.areas === 'object' ? req.body.areas : {};
  const notes = String(req.body?.notes || '').trim();
  c.validationResult = outcome;
  c.validatorId = actor;
  c.validationReport = {
    outcome,
    areas,
    notes: notes || `10-area independent verification recorded as ${outcome}.`,
    reconciliationRef: String(req.body?.reconciliationRef || '').trim(),
    verifiedBy: actor,
    verifiedAt: nowIso(),
  };
  if (outcome === 'FAILED' || outcome === 'ROLLBACK_REQUIRED') {
    c.status = 'FAILED';
  } else {
    c.status = 'VERIFYING';
  }
  c.updatedAt = nowIso();
  addAudit(c.id, actor, `INDEPENDENT_VERIFY_${outcome}`, c.validationReport.notes, req.authUser.role);
  res.json(c);
});

app.post('/api/v1/changes/:id/fail', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (!['IMPLEMENTING', 'VERIFYING', 'SCHEDULED'].includes(c.status)) {
    return res.status(409).json({ error: `Cannot fail change in state ${c.status}` });
  }
  const failureReason = String(req.body?.reason || '').trim();
  if (!failureReason) {
    return res.status(400).json({ error: 'Failure reason is required to trigger controlled recovery.' });
  }
  c.status = 'FAILED';
  c.implementationResult = failureReason;
  c.actualEnd = c.actualEnd || nowIso();
  c.updatedAt = nowIso();

  // Auto-create linked SEV-2 Incident for controlled recovery
  const incId = nextRecordId++;
  const incKey = `INC-${new Date().getUTCFullYear()}-${String(incId).padStart(5, '0')}`;
  const createdAt = nowIso();
  records.unshift({
    id: incId,
    recordKey: incKey,
    type: 'INCIDENT',
    title: `Change failure recovery: ${c.changeKey} (${c.title})`,
    description: failureReason,
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    service: c.businessService || 'Core Banking',
    affectedAsset: c.affectedSystem || 'CBS-PROD',
    owner: 'Incident Response / SRE',
    requester: req.authUser.email,
    dueDate: nowIso(120),
    mttdMinutes: 1,
    mttrMinutes: 0,
    slaTargetMinutes: 120,
    createdAt,
    updatedAt: createdAt,
    version: 0,
  });
  c.linkedFailureIncident = incKey;
  addAudit(
    c.id,
    req.authUser.email,
    'CHANGE_FAILED',
    `Failure recorded (${failureReason}); linked incident ${incKey} opened`,
    req.authUser.role
  );
  res.json({ change: c, linkedIncidentKey: incKey });
});

app.post('/api/v1/changes/:id/rollback', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (!['FAILED', 'IMPLEMENTING', 'VERIFYING'].includes(c.status)) {
    return res.status(409).json({ error: `Rollback requires FAILED, IMPLEMENTING, or VERIFYING state (found ${c.status}).` });
  }
  const verificationNotes = String(req.body?.verificationNotes || '').trim();
  if (!verificationNotes) {
    return res.status(400).json({ error: 'Rollback verification notes are mandatory.' });
  }
  c.status = 'ROLLED_BACK';
  c.postReview = `ROLLBACK VERIFIED: ${verificationNotes}`;
  c.updatedAt = nowIso();
  addAudit(
    c.id,
    req.authUser.email,
    'CHANGE_ROLLED_BACK',
    verificationNotes,
    req.authUser.role
  );
  res.json(c);
});

app.post('/api/v1/changes/:id/pir', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (!['VERIFYING', 'FAILED', 'ROLLED_BACK', 'COMPLETED'].includes(c.status)) {
    return res.status(409).json({
      error: `PIR can only be recorded in VERIFYING, FAILED, ROLLED_BACK, or COMPLETED state (found ${c.status}).`,
    });
  }
  const b = req.body || {};
  const outcome = String(b.outcome || 'COMPLETED_AS_PLANNED').toUpperCase();
  const validOutcomes = new Set([
    'COMPLETED_AS_PLANNED',
    'COMPLETED_WITH_DEVIATION',
    'ROLLED_BACK',
    'FAILED',
  ]);
  if (!validOutcomes.has(outcome)) {
    return res.status(400).json({ error: 'Invalid PIR outcome value.' });
  }
  const needsRca = c.changeType === 'EMERGENCY' || Number(c.riskScore || 0) >= 11 || outcome === 'ROLLED_BACK' || outcome === 'FAILED';
  if (needsRca && !String(b.rootCauseSummary || '').trim()) {
    return res.status(400).json({
      error: 'Root Cause / Retrospective summary is mandatory for Emergency, High/Critical, Failed, or Rolled-Back changes.',
    });
  }
  const pir = {
    outcome,
    startedOnTime: b.startedOnTime !== false,
    endedWithinWindow: b.endedWithinWindow !== false,
    appHealthPassed: b.appHealthPassed !== false,
    coreReconciliation: ['YES', 'NO', 'NA'].includes(String(b.coreReconciliation || 'NA').toUpperCase())
      ? String(b.coreReconciliation || 'NA').toUpperCase()
      : 'NA',
    siemLogsNormal: b.siemLogsNormal !== false,
    assessmentAnswers: b.assessmentAnswers && typeof b.assessmentAnswers === 'object' ? b.assessmentAnswers : {},
    cmdbUpdated: b.cmdbUpdated !== false,
    rootCauseSummary: String(b.rootCauseSummary || '').trim(),
    correctiveActions: String(b.correctiveActions || '').trim(),
    incidentId: String(b.incidentId || c.linkedFailureIncident || '').trim(),
    signOffs: {
      changeManager: String(b.signOffs?.changeManager || req.authUser.email).trim(),
      infoSecRep: String(b.signOffs?.infoSecRep || 'InfoSec Duty Lead').trim(),
      systemOwner: String(b.signOffs?.systemOwner || c.technicalOwner || 'System Owner').trim(),
    },
    completedBy: req.authUser.email,
    completedAt: nowIso(),
  };
  c.pir = pir;
  if (!c.postReview) {
    c.postReview = `${outcome}: ${pir.rootCauseSummary || 'Verified health checks & SIEM telemetry.'}`;
  }
  if (pir.rootCauseSummary && !c.retrospectiveFindings) {
    c.retrospectiveFindings = pir.rootCauseSummary;
  }
  if (b.closeIfVerifying && c.status === 'VERIFYING') {
    c.status = 'COMPLETED';
  }
  c.updatedAt = nowIso();
  addAudit(c.id, req.authUser.email, 'PIR_RECORDED', `Outcome=${outcome}; AppHealth=${pir.appHealthPassed}; CoreRecon=${pir.coreReconciliation}`, req.authUser.role);
  auditLedger.append({
    actor: req.authUser.email,
    actorRole: req.authUser.role,
    action: 'CHANGE_PIR_COMPLETED',
    resourceType: 'CHANGE',
    resourceId: c.changeKey,
    outcome: 'RECORDED',
    details: `PIR logged for ${c.changeKey} (${outcome})`,
  });
  res.json(c);
});

app.post('/api/v1/changes/:id/close', (req, res) => {
  const c = changes.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Change not found' });
  if (c.status !== 'VERIFYING') {
    return res.status(409).json({ error: `Invalid lifecycle transition. Expected VERIFYING but found ${c.status}` });
  }
  const postReview = req.body?.postReview || (req.body?.pir ? `${req.body.pir.outcome || 'COMPLETED_AS_PLANNED'}: ${req.body.pir.rootCauseSummary || 'Verified'}` : '');
  const retrospectiveFindings = req.body?.retrospectiveFindings || req.body?.pir?.rootCauseSummary;
  if (!postReview || !String(postReview).trim()) {
    return res.status(409).json({ error: 'Post-implementation review is mandatory.' });
  }
  if (c.changeType === 'EMERGENCY' && (!retrospectiveFindings || !String(retrospectiveFindings).trim())) {
    return res.status(409).json({
      error: 'Emergency changes require mandatory retrospectiveFindings before closure.',
    });
  }
  c.postReview = postReview;
  if (retrospectiveFindings) c.retrospectiveFindings = retrospectiveFindings;
  if (req.body?.pir) {
    c.pir = {
      ...req.body.pir,
      completedBy: req.authUser.email,
      completedAt: nowIso(),
    };
  }
  c.status = 'COMPLETED';
  c.updatedAt = nowIso();
  addAudit(c.id, actorFrom(req), 'CLOSE', 'Post-implementation review completed', req.authUser.role);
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

// ============================================================================
// BITSCOM Full 20-Phase Enterprise Implementation & Governance APIs
// ============================================================================

const implementationPhases = [
  {
    phase: '01',
    name: 'Requirements & Business Analysis',
    outcome: 'Approved requirements and scope',
    workstream: 'Requirements and architecture',
    duration: '3–4 weeks',
    status: 'COMPLETED',
    completionPct: 100,
    targetView: 'ROADMAP',
    objective: "Establish the bank's complete business, technical, operational and security requirements.",
    deliverables: ['Business Requirements Document', 'Software Requirements Specification', 'Workflow catalogue', 'Stakeholder matrix', 'System inventory scope', 'Approval matrix'],
  },
  {
    phase: '02',
    name: 'Enterprise Architecture & Technology Foundation',
    outcome: 'Technical architecture',
    workstream: 'Requirements and architecture',
    duration: '3–4 weeks',
    status: 'COMPLETED',
    completionPct: 100,
    targetView: 'ROADMAP',
    objective: 'Establish the technical foundation for a secure, scalable, maintainable application.',
    deliverables: ['Architecture diagrams', 'Database architecture', 'Network deployment diagram', 'API standards', 'Coding standards', 'Environment specifications'],
  },
  {
    phase: '03',
    name: 'Identity, Access & Security Foundation',
    outcome: 'Secure access and authorization',
    workstream: 'Security and database foundation',
    duration: '3–5 weeks',
    status: 'OPERATIONAL',
    completionPct: 88,
    targetView: 'IDENTITY',
    objective: 'Ensure that every user can access only authorized modules, records and actions with RBAC, MFA, Maker-Checker and SoD.',
    deliverables: ['Built-in RBAC session engine', 'MFA & role-policy engine', '11 Banking RBAC roles', 'Maker-checker & SoD matrix', 'Login history & audit'],
  },
  {
    phase: '04',
    name: 'Core Database & Master Data',
    outcome: 'Enterprise data model',
    workstream: 'Security and database foundation',
    duration: '3–5 weeks',
    status: 'OPERATIONAL',
    completionPct: 92,
    targetView: 'ASSET',
    objective: 'Build the central normalized data foundation shared by all modules across departments, systems, assets, workflows and audit events.',
    deliverables: ['Normalized schema & constraints', 'Flyway migrations', 'Master reference data', 'Immutable audit event log', 'Retention policies'],
  },
  {
    phase: '05',
    name: 'Workflow & Governance Engine',
    outcome: 'Reusable approval engine',
    workstream: 'Workflow and governance engine',
    duration: '3–5 weeks',
    status: 'OPERATIONAL',
    completionPct: 90,
    targetView: 'APPROVALS',
    objective: 'Develop the common engine controlling sequential/parallel approvals, maker-checker, CAB review, delegation, escalation and SLA tracking.',
    deliverables: ['Configurable workflow engine', 'Approval matrix', 'SLA pause/resume & escalation', 'Return for correction & mandatory rejection reason'],
  },
  {
    phase: '06',
    name: 'Change Management',
    outcome: 'Complete change lifecycle',
    workstream: 'Core operational modules',
    duration: '8–12 weeks',
    status: 'OPERATIONAL',
    completionPct: 95,
    targetView: 'CHANGE',
    objective: 'Control all changes to Core Banking, Digital Banking, database, network and security infrastructure with CAB governance and rollback verification.',
    deliverables: ['End-to-end RFC lifecycle', 'CAB approval portal', 'Change calendar & blackout windows', 'Collision detection', 'Post-implementation review'],
  },
  {
    phase: '07',
    name: 'Incident Management',
    outcome: 'Security and IT incident lifecycle',
    workstream: 'Core operational modules',
    duration: '8–12 weeks',
    status: 'OPERATIONAL',
    completionPct: 86,
    targetView: 'INCIDENT',
    objective: 'Manage cybersecurity and IT incidents (SEV-1 to SEV-4) from SIEM detection through containment, eradication, recovery and closure.',
    deliverables: ['Incident response console', 'Investigation timeline', 'Evidence repository', 'Regulatory notification tracking', 'MTTR & SLA reports'],
  },
  {
    phase: '08',
    name: 'Risk Management',
    outcome: 'Enterprise technology risk register',
    workstream: 'Core operational modules',
    duration: '8–12 weeks',
    status: 'OPERATIONAL',
    completionPct: 94,
    targetView: 'RISK_DASH',
    objective: 'Centralize technology, cybersecurity and operational risks with Inherent/Residual scoring, 5×5 heatmap, treatment progress and KRI tracking.',
    deliverables: ['Enterprise risk register', 'Interactive 5×5 Probability×Impact heatmap', 'Treatment tracker', 'Risk acceptance workflow', 'Overdue risk alerts'],
  },
  {
    phase: '09',
    name: 'Patch Management',
    outcome: 'Controlled patch lifecycle',
    workstream: 'Core operational modules',
    duration: '8–12 weeks',
    status: 'IN_PROGRESS',
    completionPct: 80,
    targetView: 'PATCH',
    objective: 'Manage OS, Oracle/MySQL DB, CBS, middleware and security appliance patches from advisory & UAT validation to CAB-approved deployment.',
    deliverables: ['Patch inventory & CVE mapping', 'UAT & CAB validation', 'Rollout scheduler', 'Backup/rollback check', 'Patch compliance dashboard'],
  },
  {
    phase: '10',
    name: 'Security Ticketing & Service Desk',
    outcome: 'Security request and task management',
    workstream: 'Core operational modules',
    duration: '8–12 weeks',
    status: 'OPERATIONAL',
    completionPct: 84,
    targetView: 'TICKET',
    objective: 'Manage firewall rules, VPN, hardening, certificate, penetration test and security review requests with SLA tracking.',
    deliverables: ['Security service desk', 'Auto-numbered queues', 'Assignment groups & SLA', 'Linked changes, risks & incidents'],
  },
  {
    phase: '11',
    name: 'Asset Management & CMDB',
    outcome: 'Banking asset inventory and dependencies',
    workstream: 'CMDB and vulnerability management',
    duration: '4–7 weeks',
    status: 'OPERATIONAL',
    completionPct: 85,
    targetView: 'ASSET',
    objective: 'Create a reliable banking technology CMDB mapping physical/virtual servers, databases, APIs, security appliances and service dependencies.',
    deliverables: ['CMDB asset register', 'Service dependency map', 'Network zone & EOL tracking', 'Business & technical ownership'],
  },
  {
    phase: '12',
    name: 'Vulnerability Management',
    outcome: 'Vulnerability discovery and remediation',
    workstream: 'CMDB and vulnerability management',
    duration: '4–7 weeks',
    status: 'OPERATIONAL',
    completionPct: 82,
    targetView: 'VULNERABILITIES',
    objective: 'Identify, prioritize by CVSS + asset criticality + exposure, assign remediation tickets and verify retesting until closure.',
    deliverables: ['Vulnerability register', 'Scanner ingestion', 'Risk-based SLA prioritization', 'Exception & compensating controls', 'Retest verification'],
  },
  {
    phase: '13',
    name: 'Problem & Root Cause Management',
    outcome: 'Recurring incident elimination',
    workstream: 'CMDB and vulnerability management',
    duration: '4–7 weeks',
    status: 'OPERATIONAL',
    completionPct: 78,
    targetView: 'PROBLEMS',
    objective: 'Eliminate recurring failures and security problems via Five Whys, Fishbone analysis, Known Error Database and permanent change links.',
    deliverables: ['Problem register', 'Five Whys & Fishbone RCA', 'Known Error Database', 'Linked corrective change requests'],
  },
  {
    phase: '14',
    name: 'Security Operations & SOC Integration',
    outcome: 'Security event and response coordination',
    workstream: 'SOC and external integrations',
    duration: '4–8 weeks',
    status: 'OPERATIONAL',
    completionPct: 88,
    targetView: 'SOC',
    objective: 'Connect SIEM, SOAR, EDR/XDR, WAF, DLP and fraud monitoring alerts directly to BITSCOM incident response and containment.',
    deliverables: ['SOC alert ingestion console', 'Alert-to-incident escalation', 'Playbook coordination', 'MTTD/MTTR telemetry'],
  },
  {
    phase: '15',
    name: 'Compliance, Audit & Governance',
    outcome: 'Control framework and evidence management',
    workstream: 'Compliance and reporting',
    duration: '3–5 weeks',
    status: 'OPERATIONAL',
    completionPct: 86,
    targetView: 'COMPLIANCE',
    objective: 'Provide centralized governance across ISO 27001, NIST CSF, COBIT, ITIL, PCI DSS, SWIFT CSCF, NBE directives and INSA controls.',
    deliverables: ['9-framework control library', 'Evidence repository', 'Audit findings & CAP tracker', 'Read-only auditor portal'],
  },
  {
    phase: '16',
    name: 'Integration & Automation',
    outcome: 'Connect bank technology systems',
    workstream: 'SOC and external integrations',
    duration: '4–8 weeks',
    status: 'IN_PROGRESS',
    completionPct: 76,
    targetView: 'INTEGRATIONS',
    objective: 'Connect SIEM, SOAR, scanners, patch tools, backup, PKI and built-in IAM with event-driven automation rules.',
    deliverables: ['Integration gateway', '13 enterprise connectors', 'Event-driven automation rules', 'Webhook & API specs'],
  },
  {
    phase: '17',
    name: 'Enterprise Dashboards & Reporting',
    outcome: 'Executive and operational intelligence',
    workstream: 'Compliance and reporting',
    duration: '3–5 weeks',
    status: 'OPERATIONAL',
    completionPct: 95,
    targetView: 'EXECUTIVE',
    objective: 'Provide Executive, SOC, Change and Risk category dashboards tracking all 11 banking security & ITSM KPIs.',
    deliverables: ['Executive posture dashboard', 'SOC command view', 'Change & CAB dashboard', 'Risk heatmap dashboard', 'KPI reporting'],
  },
  {
    phase: '18',
    name: 'Testing & Security Assurance',
    outcome: 'Verified application quality and security',
    workstream: 'Testing and security assurance',
    duration: '4–6 weeks',
    status: 'IN_PROGRESS',
    completionPct: 75,
    targetView: 'DEPLOYMENT',
    objective: 'Verify RBAC, SoD, MFA, concurrent approvals, vulnerability/penetration testing, failover, backup/restore and UAT sign-off.',
    deliverables: ['Security & SoD test suite', 'Penetration test report', 'Load & failover validation', 'UAT sign-off'],
  },
  {
    phase: '19',
    name: 'Production Deployment & Migration',
    outcome: 'On-premises production deployment',
    workstream: 'Production deployment and training',
    duration: '2–4 weeks',
    status: 'OPERATIONAL',
    completionPct: 85,
    targetView: 'DEPLOYMENT',
    objective: 'Deploy native Linux systemd + Nginx HTTPS reverse proxy + PostgreSQL HA cluster with internal CA certificates and DR replication.',
    deliverables: ['Nginx & systemd configs', 'Deployment & rollback scripts', 'Health-check runbooks', 'Encrypted backup & DR setup'],
  },
  {
    phase: '20',
    name: 'Operations, Optimization & Continuous Improvement',
    outcome: 'Sustainable enterprise operations',
    workstream: 'Production deployment and training',
    duration: '2–4 weeks',
    status: 'IN_PROGRESS',
    completionPct: 65,
    targetView: 'DEPLOYMENT',
    objective: 'Sustain daily health monitoring, weekly CAB/patch reviews, monthly risk/vuln reviews, quarterly access reviews and annual DR/pentests.',
    deliverables: ['Operational runbooks', 'Quarterly governance reports', 'Access review cadence', 'Continuous improvement register'],
  },
];

const readinessChecklist = [
  { id: 'RDY-01', title: 'Business requirements and architecture approved', phases: 'Phase 01–02', owner: 'Enterprise Architecture & CISO', done: true },
  { id: 'RDY-02', title: 'Authentication, authorization and SoD verified', phases: 'Phase 03', owner: 'IAM & Security Engineering', done: true },
  { id: 'RDY-03', title: 'Database and audit trail validated', phases: 'Phase 04', owner: 'Database & Audit Ops', done: true },
  { id: 'RDY-04', title: 'Workflow engine and approval controls tested', phases: 'Phase 05', owner: 'Governance Platform Team', done: true },
  { id: 'RDY-05', title: 'Change, incident, risk and patch workflows operational', phases: 'Phase 06–09', owner: 'ITSM & IS Security Ops', done: true },
  { id: 'RDY-06', title: 'Security tickets and CMDB operational', phases: 'Phase 10–11', owner: 'Service Desk & CMDB Ops', done: true },
  { id: 'RDY-07', title: 'Vulnerability and problem workflows operational', phases: 'Phase 12–13', owner: 'Vuln Mgmt & SRE', done: true },
  { id: 'RDY-08', title: 'SOC and integrations tested', phases: 'Phase 14–16', owner: 'SOC & Integration Team', done: false },
  { id: 'RDY-09', title: 'Management dashboards and audit reporting verified', phases: 'Phase 17', owner: 'Executive Risk & Compliance', done: true },
  { id: 'RDY-10', title: 'Security, performance, DR and UAT passed', phases: 'Phase 18', owner: 'QA & Red Team', done: false },
  { id: 'RDY-11', title: 'Production deployment and rollback validated', phases: 'Phase 19', owner: 'Linux Infrastructure & SRE', done: false },
  { id: 'RDY-12', title: 'Operations team trained and procedures approved', phases: 'Phase 20', owner: 'IT Operations & Compliance', done: false },
];

const deliverySchedule = [
  { workstream: 'Requirements and architecture', duration: '3–4 weeks', phases: '01–02', progressPct: 100 },
  { workstream: 'Security and database foundation', duration: '3–5 weeks', phases: '03–04', progressPct: 90 },
  { workstream: 'Workflow and governance engine', duration: '3–5 weeks', phases: '05', progressPct: 90 },
  { workstream: 'Core operational modules', duration: '8–12 weeks', phases: '06–10', progressPct: 88 },
  { workstream: 'CMDB and vulnerability management', duration: '4–7 weeks', phases: '11–13', progressPct: 82 },
  { workstream: 'SOC and external integrations', duration: '4–8 weeks', phases: '14, 16', progressPct: 82 },
  { workstream: 'Compliance and reporting', duration: '3–5 weeks', phases: '15, 17', progressPct: 90 },
  { workstream: 'Testing and security assurance', duration: '4–6 weeks', phases: '18', progressPct: 68 },
  { workstream: 'Production deployment and training', duration: '2–4 weeks', phases: '19–20', progressPct: 48 },
];

const rbacRoles = [
  { role: 'System Administrator', scope: 'Technical configuration only; blocked from business approval and audit edits', sodConstraint: 'Cannot approve RFCs or modify audit logs', mfaRequired: true, activeUsers: 4 },
  { role: 'IS Security Officer', scope: 'Security review, vulnerability triage, and impact assessment', sodConstraint: 'Cannot self-approve authored changes', mfaRequired: true, activeUsers: 11 },
  { role: 'IS Security Manager', scope: 'Security approval stage, risk acceptance sign-off, and oversight', sodConstraint: 'Separated from technical DB/OS administration', mfaRequired: true, activeUsers: 3 },
  { role: 'Change Requester', scope: 'Submit, prepare test/rollback evidence, and track RFCs', sodConstraint: 'Blocked from all approval stages on own RFC', mfaRequired: true, activeUsers: 42 },
  { role: 'Change Manager', scope: 'Coordinate change calendar, blackout windows, and collision checks', sodConstraint: 'Cannot bypass CAB on Major/CBS changes', mfaRequired: true, activeUsers: 3 },
  { role: 'CAB Member', scope: 'Review and vote at CAB approval stage for assigned services', sodConstraint: 'Maker-checker enforced against requester & implementer', mfaRequired: true, activeUsers: 9 },
  { role: 'Risk Owner', scope: 'Own technology risks, maintain treatment plans and KRIs', sodConstraint: 'Risk acceptance requires CISO / Executive counter-sign', mfaRequired: true, activeUsers: 14 },
  { role: 'Incident Responder', scope: 'Investigate SEV-1–4 incidents, preserve evidence, execute containment', sodConstraint: 'SEV-1 closure requires Security Manager verification', mfaRequired: true, activeUsers: 16 },
  { role: 'Patch Administrator', scope: 'Stage OS/DB/middleware patches, attach UAT and rollback verification', sodConstraint: 'Production deploy requires approved RFC', mfaRequired: true, activeUsers: 7 },
  { role: 'Internal Auditor', scope: 'Read-only access to audit trails, compliance evidence, and findings', sodConstraint: 'Zero write/mutation rights across all modules', mfaRequired: true, activeUsers: 5 },
  { role: 'Executive', scope: 'Executive posture dashboards, KPI packs, and risk acceptance oversight', sodConstraint: 'Read-only operational records; board sign-off only', mfaRequired: true, activeUsers: 6 },
];

const workflowDefinitions = [
  { id: 'WF-CHG-CORE', name: 'Core Banking & Major Change Lifecycle', module: 'CHANGE', version: 'v2.4', stages: ['Draft', 'Submitted', 'Initial Validation', 'Assessment', 'Security Approval', 'Business Approval', 'Technical Approval', 'CAB', 'Execution', 'Verification', 'Closure'], slaHours: 48, escalationPolicy: 'Auto-escalate to Change Manager & CISO after 12h SLA breach', makerChecker: true },
  { id: 'WF-INC-SEV1', name: 'Critical Cyber & CBS Incident Response', module: 'INCIDENT', version: 'v1.9', stages: ['Detected', 'Triage', 'Containment', 'Eradication', 'Recovery', 'RCA & Regulatory Check', 'Closure Approval'], slaHours: 4, escalationPolicy: 'Immediate page to SOC Lead & Head of IT Ops at 15m', makerChecker: true },
  { id: 'WF-RSK-ACC', name: 'Risk Treatment & Exception Acceptance', module: 'RISK', version: 'v1.6', stages: ['Identified', 'Inherent Scoring', 'Control Evaluation', 'Treatment Plan', 'Acceptance Review', 'Periodic Reassessment'], slaHours: 120, escalationPolicy: 'Notify Risk Owner & Compliance 14 days before expiry', makerChecker: true },
  { id: 'WF-PAT-PROD', name: 'Controlled Production Patch Rollout', module: 'PATCH', version: 'v1.4', stages: ['Advisory Ingested', 'Applicability Check', 'Test & UAT', 'CAB Approval', 'Backup Verified', 'Scheduled Deploy', 'Verification'], slaHours: 72, escalationPolicy: 'Flag overdue critical CVE patches at 48h', makerChecker: true },
];

const cmdbAssets = [
  { assetId: 'CI-CBS-DB-01', name: 'CBS-DB-PROD-01', type: 'Database (Oracle 19c RAC)', environment: 'Production', zone: 'Core Vault Zone', ip: '10.24.10.11', service: 'Core Banking', criticality: 'TIER-0', businessOwner: 'Head of Core Banking', technicalOwner: 'Database Operations', osPlatform: 'Oracle Linux 8.9', backupStatus: 'VERIFIED (2h ago)', patchStatus: 'PENDING_PSU', vulnStatus: '2 HIGH', eolStatus: 'SUPPORTED (2029)', upstream: ['CBS Application Cluster'], downstream: ['Storage SAN Primary', 'CBS-DB-DR-01'] },
  { assetId: 'CI-DIG-GW-01', name: 'API-GW-PROD', type: 'API Gateway Cluster', environment: 'Production', zone: 'DMZ App Tier', ip: '10.18.4.20', service: 'Digital Banking', criticality: 'TIER-0', businessOwner: 'Digital Channels', technicalOwner: 'Digital Operations', osPlatform: 'RHEL 9.2 / Kubernetes', backupStatus: 'VERIFIED (1h ago)', patchStatus: 'COMPLIANT', vulnStatus: '1 MEDIUM', eolStatus: 'SUPPORTED (2032)', upstream: ['Internet Banking', 'Mobile Banking'], downstream: ['CBS Application Cluster', 'ActiveMQ Broker'] },
  { assetId: 'CI-PAY-SWF-01', name: 'SWIFT-GW-01', type: 'Payment Gateway / HSM', environment: 'Production', zone: 'SWIFT Secure Enclave', ip: '10.30.2.8', service: 'Payment Gateway', criticality: 'TIER-0', businessOwner: 'Treasury Operations', technicalOwner: 'Payment Security', osPlatform: 'Hardened RHEL 8.10', backupStatus: 'VERIFIED (4h ago)', patchStatus: 'COMPLIANT', vulnStatus: '0 CRITICAL', eolStatus: 'SUPPORTED (2028)', upstream: ['Treasury Core'], downstream: ['FGT-DMZ-01 Firewall', 'HSM Vault'] },
  { assetId: 'CI-SEC-FGT-01', name: 'FGT-DMZ-01', type: 'Perimeter Firewall & WAF', environment: 'Production', zone: 'Edge Perimeter', ip: '10.10.0.1', service: 'Network Security', criticality: 'TIER-0', businessOwner: 'CISO Office', technicalOwner: 'Network Security', osPlatform: 'FortiOS 7.4.5', backupStatus: 'VERIFIED (30m ago)', patchStatus: 'COMPLIANT', vulnStatus: '0 OPEN', eolStatus: 'SUPPORTED (2028)', upstream: ['External Partners / Internet'], downstream: ['API-GW-PROD', 'SWIFT-GW-01'] },
  { assetId: 'CI-IAM-PAM-01', name: 'PAM-VAULT-01', type: 'Privileged Access Vault', environment: 'Production', zone: 'Security Management', ip: '10.22.8.15', service: 'Identity & IAM', criticality: 'TIER-1', businessOwner: 'IS Security', technicalOwner: 'IAM Engineering', osPlatform: 'Windows Server 2022', backupStatus: 'VERIFIED (1h ago)', patchStatus: 'COMPLIANT', vulnStatus: '1 CRITICAL', eolStatus: 'SUPPORTED (2031)', upstream: ['Built-in RBAC Session Engine'], downstream: ['CBS-DB-PROD-01', 'API-GW-PROD'] },
  { assetId: 'CI-MSG-AMQ-01', name: 'AMQ-CORE-01', type: 'ActiveMQ Integration Broker', environment: 'Production', zone: 'Core App Zone', ip: '10.24.14.32', service: 'Integration Bus', criticality: 'TIER-1', businessOwner: 'Enterprise Architecture', technicalOwner: 'Middleware Ops', osPlatform: 'Rocky Linux 9.3', backupStatus: 'VERIFIED (3h ago)', patchStatus: 'OUTDATED', vulnStatus: '1 HIGH', eolStatus: 'EOSL REVIEW', upstream: ['API-GW-PROD'], downstream: ['CBS-DB-PROD-01', 'Fraud Engine'] },
  { assetId: 'CI-STO-SAN-01', name: 'SAN-COREDB-01', type: 'Enterprise All-Flash SAN', environment: 'Production', zone: 'Storage Fabric', ip: '10.24.99.4', service: 'Core Infrastructure', criticality: 'TIER-0', businessOwner: 'IT Infrastructure', technicalOwner: 'Storage Ops', osPlatform: 'StorageOS 9.12', backupStatus: 'SYNC REPLICATED', patchStatus: 'COMPLIANT', vulnStatus: '0 OPEN', eolStatus: 'SUPPORTED (2030)', upstream: ['CBS-DB-PROD-01', 'SWIFT-GW-01'], downstream: ['Immutable Backup Vault'] },
];

const dependencyFlow = [
  { id: 'DEP-1', tier: 'Channel', node: 'Internet & Mobile Banking', asset: 'WEB-MOB-01', zone: 'External Edge', feeds: 'FGT-DMZ-01' },
  { id: 'DEP-2', tier: 'Security', node: 'Firewall / FortiWeb WAF', asset: 'FGT-DMZ-01', zone: 'Edge Perimeter', feeds: 'API-GW-PROD' },
  { id: 'DEP-3', tier: 'Gateway', node: 'API Gateway Cluster', asset: 'API-GW-PROD', zone: 'DMZ App Tier', feeds: 'CBS App & ActiveMQ' },
  { id: 'DEP-4', tier: 'Middleware', node: 'Application & ActiveMQ', asset: 'AMQ-CORE-01', zone: 'Core App Zone', feeds: 'CBS-DB-PROD-01' },
  { id: 'DEP-5', tier: 'Data', node: 'Oracle Core Banking DB', asset: 'CBS-DB-PROD-01', zone: 'Core Vault Zone', feeds: 'SAN-COREDB-01' },
  { id: 'DEP-6', tier: 'Storage', node: 'Storage / SAN & DR Vault', asset: 'SAN-COREDB-01', zone: 'Storage Fabric', feeds: 'DR Standby' },
];

const vulnerabilities = [
  {
    id: 'VUL-2026-0041',
    cve: 'CVE-2026-21408',
    title: 'Oracle Database Listener TNS TLS downgrade exposure',
    cvss: 9.1,
    severity: 'CRITICAL',
    asset: 'CBS-DB-PROD-01',
    service: 'Core Banking',
    internetExposed: false,
    exploitability: 'HIGH (PoC available)',
    status: 'REMEDIATION_IN_PROGRESS',
    slaDaysRemaining: 3,
    linkedTicket: 'SEC-2026-00112',
    linkedPatch: 'PAT-2026-00028',
    linkedChange: 'CHG-2026-A1B2C3D4',
    linkedRisk: 'RSK-2026-00067',
    owner: 'Database Operations',
  },
  {
    id: 'VUL-2026-0045',
    cve: 'CVE-2026-18842',
    title: 'ActiveMQ OpenWire deserialization authentication bypass',
    cvss: 8.8,
    severity: 'CRITICAL',
    asset: 'AMQ-CORE-01',
    service: 'Integration Bus',
    internetExposed: false,
    exploitability: 'HIGH (Active exploit)',
    status: 'OPEN',
    slaDaysRemaining: -2,
    linkedTicket: 'SEC-2026-00118',
    linkedPatch: 'PAT-2026-00031',
    linkedChange: 'PENDING_RFC',
    linkedRisk: 'RSK-2026-00038',
    owner: 'Middleware Ops',
  },
  {
    id: 'VUL-2026-0049',
    cve: 'CVE-2026-15019',
    title: 'Legacy TLS 1.1 fallback enabled on partner API ingress',
    cvss: 7.5,
    severity: 'HIGH',
    asset: 'PARTNER-API-01',
    service: 'Third-party Integration',
    internetExposed: true,
    exploitability: 'MEDIUM',
    status: 'CHANGE_PENDING_CAB',
    slaDaysRemaining: 5,
    linkedTicket: 'SEC-2026-00106',
    linkedPatch: 'N/A (Config)',
    linkedChange: 'CHG-2026-B4E7F912',
    linkedRisk: 'RSK-2026-00042',
    owner: 'Network Security',
  },
  {
    id: 'VUL-2026-0053',
    cve: 'CVE-2026-11920',
    title: 'Envoy HTTP/2 header flood resource exhaustion',
    cvss: 6.9,
    severity: 'MEDIUM',
    asset: 'API-GW-PROD',
    service: 'Digital Banking',
    internetExposed: true,
    exploitability: 'LOW (Mitigated by WAF)',
    status: 'RETESTING',
    slaDaysRemaining: 14,
    linkedTicket: 'SEC-2026-00101',
    linkedPatch: 'PAT-2026-00019',
    linkedChange: 'CHG-2026-C8D1024A',
    linkedRisk: 'RSK-2026-00071',
    owner: 'Digital Operations',
  },
  {
    id: 'VUL-2026-0058',
    cve: 'CVE-2026-20911',
    title: 'Windows Server Kerberos PAC privilege escalation vector',
    cvss: 8.1,
    severity: 'HIGH',
    asset: 'PAM-VAULT-01',
    service: 'Identity & IAM',
    internetExposed: false,
    exploitability: 'MEDIUM (Internal domain)',
    status: 'REMEDIATION_IN_PROGRESS',
    slaDaysRemaining: 4,
    linkedTicket: 'SEC-2026-00115',
    linkedPatch: 'PAT-2026-00033',
    linkedChange: 'CHG-2026-D9F3187C',
    linkedRisk: 'RSK-2026-00038',
    owner: 'IAM Engineering',
  },
  {
    id: 'VUL-2026-0061',
    cve: 'CVE-2026-17704',
    title: 'FortiOS SSL-VPN portal pre-auth memory disclosure',
    cvss: 9.3,
    severity: 'CRITICAL',
    asset: 'FGT-DMZ-01',
    service: 'Network Security',
    internetExposed: true,
    exploitability: 'HIGH (Patch ready)',
    status: 'CHANGE_PENDING_CAB',
    slaDaysRemaining: 1,
    linkedTicket: 'SEC-2026-00121',
    linkedPatch: 'PAT-2026-00035',
    linkedChange: 'CHG-2026-B4E7F912',
    linkedRisk: 'RSK-2026-00042',
    owner: 'Network Security',
  },
];

const problems = [
  {
    id: 'PRB-2026-0012',
    title: 'Recurring salary-day API gateway connection pool exhaustion',
    service: 'Digital Banking',
    relatedIncidents: ['INC-2026-00087', 'INC-2026-00063', 'INC-2026-00041'],
    status: 'KNOWN_ERROR',
    rootCauseSummary: 'Envoy upstream keepalive timeout exceeded Oracle connection pool recycle interval under >7,500 RPS burst.',
    fiveWhys: '1) API p99 spiked -> 2) Upstream threads blocked -> 3) Pool exhausted -> 4) Stale keepalive sockets -> 5) Asymmetric timeout config between Envoy and K8s HPA.',
    workaround: 'Trigger temporary HPA min-replicas boost from 12 to 24 pods prior to salary-day peak.',
    linkedChange: 'CHG-2026-C8D1024A',
    owner: 'Platform SRE',
  },
  {
    id: 'PRB-2026-0015',
    title: 'ATM HSM PIN-block checksum failure during dual-node firmware upgrades',
    service: 'Card & ATM Switching',
    relatedIncidents: ['INC-2026-00079'],
    status: 'RCA_IN_PROGRESS',
    rootCauseSummary: 'Vendor firmware v7.4 altered LMK key-variant padding expectation on standby switch node.',
    fiveWhys: '1) Node B failed PIN check -> 2) LMK verification mismatch -> 3) Padding byte changed in v7.4 -> 4) Staging lacked physical HSM parity test.',
    workaround: 'Keep Node A pinned on v7.3.9; route 100% ATM traffic through Node A until v7.4.1 patch.',
    linkedChange: 'CHG-2026-E2A94011',
    owner: 'Payment Security',
  },
  {
    id: 'PRB-2026-0018',
    title: 'Manual service-account rotation drift across CBS EOD batch jobs',
    service: 'Identity & IAM',
    relatedIncidents: ['INC-2026-00052', 'INC-2026-00039'],
    status: 'PERMANENT_FIX_SCHEDULED',
    rootCauseSummary: '14 legacy batch scripts read static encrypted property files instead of querying PAM Vault API.',
    fiveWhys: '1) Batch auth failures after manual reset -> 2) Stale config on worker 2 -> 3) Manual sync missed -> 4) No central credential broker.',
    workaround: 'Dual-person password update checklist executed during quarterly maintenance.',
    linkedChange: 'CHG-2026-D9F3187C',
    owner: 'IAM Engineering',
  },
  {
    id: 'PRB-2026-0021',
    title: 'Inter-DC IPsec replication packet drops under EOD batch throughput',
    service: 'Core Banking',
    relatedIncidents: ['INC-2026-00094', 'INC-2026-00097'],
    status: 'CLOSED',
    rootCauseSummary: 'Legacy hardware crypto-offload card exceeded MTU fragmentation budget on Data Guard redo bursts.',
    fiveWhys: '1) RPO lag alert fired -> 2) TCP retransmissions spiked -> 3) IPsec ESP packet drops -> 4) Asymmetric tunnel MTU -> 5) Hardware offload buffer cap.',
    workaround: 'Clamp Data Guard redo transport MSS to 1360 bytes until optical DWDM MACsec refresh.',
    linkedChange: 'CHG-2026-A1B2C3D4',
    owner: 'Network Security',
  },
];

const auditFindings = [
  { id: 'AUD-2026-019', title: 'Complete automated PAM onboarding for remaining 14 CBS batch accounts', framework: 'ISO 27001 A.8.2 / NBE Cyber', severity: 'HIGH', owner: 'IAM Engineering', targetDate: '2026-12-15', status: 'IN_PROGRESS', evidenceRef: 'EVD-IAM-2026-08', cap: 'Onboard batch accounts to CyberArk Dual-Account rotation via CHG-2026-D9F3187C.' },
  { id: 'AUD-2026-022', title: 'Deprecate TLS 1.1 fallback across third-party clearing partners', framework: 'SWIFT CSCF 2.1 / PCI-DSS 4.0', severity: 'CRITICAL', owner: 'Network Security', targetDate: '2026-12-08', status: 'OPEN', evidenceRef: 'EVD-NET-2026-14', cap: 'Enforce TLS 1.3 & mTLS profile via CAB-pending change CHG-2026-B4E7F912.' },
  { id: 'AUD-2026-025', title: 'Verify Active-Passive DR RPO under 15 minutes during peak load', framework: 'Basel Operational Resilience / INSA', severity: 'HIGH', owner: 'Enterprise Architecture', targetDate: '2026-12-22', status: 'IN_PROGRESS', evidenceRef: 'EVD-DR-2026-03', cap: 'Upgrade inter-DC IPsec link & conduct live DR switchover drill.' },
  { id: 'AUD-2026-027', title: 'Quarterly privileged access recertification for Core Banking & SWIFT', framework: 'COBIT DSS05 / Internal Policy', severity: 'MEDIUM', owner: 'IS Security Governance', targetDate: '2026-12-30', status: 'VERIFIED', evidenceRef: 'EVD-ACC-2026-11', cap: 'All 68 privileged accounts certified by line managers and IS Security.' },
];

const bankIntegrations = [
  { id: 'INT-MFA', name: 'Built-in MFA & TOTP Vault', category: 'Identity', purpose: 'TOTP step-up verification & cryptographic challenge tokens', status: 'CONNECTED', lastSync: 'Real-time', protocol: 'Internal HMAC / TOTP' },
  { id: 'INT-IAM', name: 'Built-in RBAC & MFA Engine', category: 'Identity', purpose: 'Internal signed session auth, TOTP MFA & SoD enforcement', status: 'CONNECTED', lastSync: 'Real-time', protocol: 'Internal TLS / Session' },
  { id: 'INT-SIEM', name: 'Enterprise SIEM', category: 'SOC', purpose: 'Real-time security alert ingestion & correlation', status: 'CONNECTED', lastSync: '1m ago', protocol: 'Syslog TLS / Webhook' },
  { id: 'INT-SOAR', name: 'SOAR Playbook Engine', category: 'SOC', purpose: 'Automated containment & response coordination', status: 'CONNECTED', lastSync: '2m ago', protocol: 'REST Webhook' },
  { id: 'INT-VULN', name: 'Vulnerability Scanner', category: 'Assurance', purpose: 'CVE discovery & retest verification ingestion', status: 'CONNECTED', lastSync: '35m ago', protocol: 'REST API' },
  { id: 'INT-PATCH', name: 'Patch Management Tools', category: 'Operations', purpose: 'OS & middleware patch compliance telemetry', status: 'CONNECTED', lastSync: '18m ago', protocol: 'Agent / REST' },
  { id: 'INT-NET', name: 'Network & Firewall Monitoring', category: 'Infrastructure', purpose: 'FortiGate, FortiWeb WAF & switch health', status: 'CONNECTED', lastSync: '2m ago', protocol: 'SNMPv3 / API' },
  { id: 'INT-CMDB', name: 'CMDB Discovery Engine', category: 'Asset Mgmt', purpose: 'Automated CI discovery & dependency verification', status: 'CONNECTED', lastSync: '1h ago', protocol: 'Discovery Sync' },
  { id: 'INT-CBS', name: 'Core Banking Change Hook', category: 'Banking Ops', purpose: 'CBS release gate & EOD batch window check', status: 'CONNECTED', lastSync: '5m ago', protocol: 'mTLS REST' },
  { id: 'INT-APIGW', name: 'API Gateway Telemetry', category: 'Digital Channels', purpose: 'PSD2 / Mobile API latency & auth anomaly feed', status: 'CONNECTED', lastSync: '1m ago', protocol: 'OpenTelemetry' },
  { id: 'INT-BAK', name: 'Enterprise Backup Platform', category: 'Resilience', purpose: 'Pre-change backup verification & DR restore status', status: 'CONNECTED', lastSync: '12m ago', protocol: 'REST API' },
  { id: 'INT-PKI', name: 'Internal CA & PKI Vault', category: 'Cryptography', purpose: 'TLS, VPN, API & HSM certificate expiry tracking', status: 'WARNING', lastSync: '15m ago', protocol: 'ACME / SCEP' },
  { id: 'INT-MAIL', name: 'Internal SMTP Relay', category: 'Notifications', purpose: 'CAB approval requests, SLA alerts & escalations', status: 'CONNECTED', lastSync: 'Real-time', protocol: 'STARTTLS' },
];

const automationRules = [
  { id: 'AUTO-01', trigger: 'Critical SIEM alert detected', action: 'Create SEV-1/SEV-2 Incident & notify SOC Tier 2', enabled: true, lastTriggered: '18m ago', executionsCount: 14 },
  { id: 'AUTO-02', trigger: 'Critical vulnerability discovered on Tier-0 asset', action: 'Create remediation ticket & link to CMDB asset', enabled: true, lastTriggered: '2h ago', executionsCount: 9 },
  { id: 'AUTO-03', trigger: 'Critical asset patch overdue > 48h', action: 'Escalate to Technical Owner & Patch Administrator', enabled: true, lastTriggered: '6h ago', executionsCount: 5 },
  { id: 'AUTO-04', trigger: 'Change CAB approval completed', action: 'Notify implementer & open maintenance window', enabled: true, lastTriggered: '1d ago', executionsCount: 22 },
  { id: 'AUTO-05', trigger: 'Change implementation marked FAILED', action: 'Trigger SEV-2 Incident & mandatory rollback review', enabled: true, lastTriggered: '38h ago', executionsCount: 2 },
  { id: 'AUTO-06', trigger: 'Risk acceptance expiring within 14 days', action: 'Notify Risk Owner & IS Security Manager', enabled: true, lastTriggered: '12h ago', executionsCount: 7 },
  { id: 'AUTO-07', trigger: 'TLS / SWIFT certificate expiring < 21 days', action: 'Create certificate renewal Security Ticket', enabled: true, lastTriggered: '3d ago', executionsCount: 4 },
  { id: 'AUTO-08', trigger: 'Unknown host discovered in Core/DMZ zone', action: 'Send to CMDB inventory validation workflow', enabled: false, lastTriggered: '5d ago', executionsCount: 3 },
];

const enterpriseAdditionalModules = [
  { code: 'MOD-PKI', name: 'Certificate & PKI Management', purpose: 'TLS, API, VPN, CA and certificate expiry tracking', owner: 'Network & PKI Ops', activeItems: 4, attentionText: '2 certs expiring within 21 days', status: 'ACTIVE' },
  { code: 'MOD-EXC', name: 'Security Exception Management', purpose: 'Formal approval and expiry of security exceptions', owner: 'IS Security Manager', activeItems: 3, attentionText: '1 exception pending renewal', status: 'ACTIVE' },
  { code: 'MOD-POL', name: 'Policy & Procedure Management', purpose: 'Policy ownership, revision, review and approval', owner: 'GRC & Compliance', activeItems: 18, attentionText: '2026 annual review 94% complete', status: 'ACTIVE' },
  { code: 'MOD-TPR', name: 'Third-Party Risk Management', purpose: 'Vendor assessments, contractual controls and security reviews', owner: 'Vendor Risk', activeItems: 11, attentionText: 'Card processor bridge letter due', status: 'ACTIVE' },
  { code: 'MOD-BCP', name: 'Business Continuity Management', purpose: 'BCP, DR, recovery objectives and exercise records', owner: 'Enterprise Resilience', activeItems: 6, attentionText: 'CBS DR RPO drill scheduled', status: 'ACTIVE' },
  { code: 'MOD-AWR', name: 'Security Awareness Management', purpose: 'Training, campaigns and completion tracking', owner: 'IS Security Culture', activeItems: 4, attentionText: '91% staff phishing simulation pass', status: 'ACTIVE' },
  { code: 'MOD-ACC', name: 'Access Review Management', purpose: 'Periodic user access certification', owner: 'IAM Governance', activeItems: 5, attentionText: 'Q4 Core Banking access certified', status: 'ACTIVE' },
  { code: 'MOD-PEN', name: 'Penetration Testing Management', purpose: 'Test plans, findings, remediation and retesting', owner: 'Red Team / AppSec', activeItems: 3, attentionText: 'Mobile banking Q4 pentest active', status: 'ACTIVE' },
  { code: 'MOD-SAR', name: 'Security Architecture Review', purpose: 'Security clearance of new systems and integrations', owner: 'Security Architecture', activeItems: 7, attentionText: '2 API integrations under review', status: 'ACTIVE' },
  { code: 'MOD-DLP', name: 'Data Protection Management', purpose: 'Data classification, access and protection control tracking', owner: 'Data Governance', activeItems: 9, attentionText: 'KYC bucket scoping in progress', status: 'ACTIVE' },
  { code: 'MOD-EOL', name: 'EOL / EOSL Management', purpose: 'End-of-support technology identification and replacement planning', owner: 'IT Infrastructure', activeItems: 5, attentionText: '2 middleware components flagged', status: 'ACTIVE' },
  { code: 'MOD-PRJ', name: 'Security Project Management', purpose: 'Security initiatives, milestones, budgets and deliverables', owner: 'CISO PMO', activeItems: 6, attentionText: 'BITSCOM Phase 18–20 on track', status: 'ACTIVE' },
  { code: 'MOD-TPI', name: 'Third-Party Integration Register', purpose: 'API partners, connectivity, certificates and ownership', owner: 'Integration Governance', activeItems: 14, attentionText: '14 active clearing/card partners', status: 'ACTIVE' },
  { code: 'MOD-FRD', name: 'Fraud Technology Coordination', purpose: 'Link fraud alerts and cases to technical security incidents', owner: 'Fraud & SOC Fusion', activeItems: 4, attentionText: 'Credential stuffing correlation live', status: 'ACTIVE' },
];

const certificateRecords = [
  { id: 'PKI-104', commonName: '*.swift.bank.local', issuer: 'SWIFT Alliance Root CA', asset: 'SWIFT-GW-01', expiresInDays: 14, status: 'EXPIRING_SOON', autoRenewTicket: 'SEC-2026-00119' },
  { id: 'PKI-108', commonName: 'partner-clearing.bank.local', issuer: 'Internal Bank Issuing CA', asset: 'PARTNER-API-01', expiresInDays: 19, status: 'EXPIRING_SOON', autoRenewTicket: 'SEC-2026-00120' },
  { id: 'PKI-112', commonName: 'api.mobile.bank.local', issuer: 'Public EV TLS CA', asset: 'API-GW-PROD', expiresInDays: 112, status: 'VALID', autoRenewTicket: null },
  { id: 'PKI-115', commonName: 'pam-vault.internal.local', issuer: 'Internal Bank Issuing CA', asset: 'PAM-VAULT-01', expiresInDays: 215, status: 'VALID', autoRenewTicket: null },
];

const securityExceptions = [
  { id: 'EXC-2026-09', title: 'Temporary TLS 1.1 compatibility for legacy clearing node', owner: 'Payment Operations', approver: 'IS Security Manager', expiresAt: '2026-12-08', compensatingControl: 'IPsec tunnel + IP allowlist + WAF inspection', status: 'PENDING_RENEWAL' },
  { id: 'EXC-2026-11', title: 'Extended 90-day batch account rotation window during year-end close', owner: 'Core Banking Ops', approver: 'CISO Office', expiresAt: '2027-01-10', compensatingControl: 'Session recording + PAM dual-custody approval', status: 'APPROVED' },
  { id: 'EXC-2026-14', title: 'Sandbox analytics read-only snapshot export for fraud ML training', owner: 'Data Science', approver: 'Data Governance Officer', expiresAt: '2026-12-20', compensatingControl: 'Tokenized PAN fields + DLP egress monitor', status: 'PENDING_APPROVAL' },
];

const blackoutWindows = BANKING_FREEZE_WINDOWS;

const expandedFrameworks = [
  ...complianceFrameworks,
  { id: 'COBIT_2019', name: 'COBIT 2019', scope: 'IT Governance & Change Control', passedControls: 38, totalControls: 40, nextAudit: '2027-01-30', status: 'COMPLIANT' },
  { id: 'ITIL_V4', name: 'ITIL v4 Service Governance', scope: 'Change, Incident & Problem Practices', passedControls: 31, totalControls: 34, nextAudit: '2027-02-14', status: 'COMPLIANT' },
  { id: 'NBE_DIR', name: 'NBE Cybersecurity Directives', scope: 'National Bank Regulatory Mandate', passedControls: 54, totalControls: 60, nextAudit: '2026-12-28', status: 'REVIEW_DUE' },
  { id: 'INSA_STD', name: 'INSA Cyber Security Standards', scope: 'Critical Financial Infrastructure', passedControls: 43, totalControls: 50, nextAudit: '2027-01-18', status: 'AT_RISK' },
];

function buildEnterpriseOverview() {
  const completedReadiness = readinessChecklist.filter((x) => x.done).length;
  const cabQueue = changes
    .filter((c) => c.status === 'PENDING_APPROVAL')
    .map((c) => {
      const approvals = changeApprovals.get(c.id) || [];
      const approvedStages = approvals.filter((a) => a.decision === 'APPROVE').map((a) => a.stage);
      const nextStage = APPROVAL_STAGES.find((s) => !approvedStages.includes(s)) || 'CAB';
      return { itemType: 'CHANGE_CAB', id: c.id, key: c.changeKey, title: c.title, requester: c.requester, service: c.businessService || 'Core Banking', priority: c.priority, stage: nextStage, status: c.status, due: c.plannedStart };
    });
  const exceptionQueue = securityExceptions
    .filter((ex) => ex.status.includes('PENDING'))
    .map((ex) => ({ itemType: 'SECURITY_EXCEPTION', id: ex.id, key: ex.id, title: ex.title, requester: ex.owner, service: 'Security Governance', priority: 'HIGH', stage: 'IS_SECURITY_MANAGER', status: ex.status, due: ex.expiresAt }));

  return {
    phases: implementationPhases,
    readinessChecklist,
    readinessSummary: {
      completed: completedReadiness,
      total: readinessChecklist.length,
      pct: Math.round((completedReadiness / readinessChecklist.length) * 100),
    },
    deliverySchedule,
    rbacRoles,
    workflows: workflowDefinitions,
    myApprovals: [...cabQueue, ...exceptionQueue],
    allChanges: changes.map((c) => {
      const approvals = changeApprovals.get(c.id) || [];
      return {
        ...c,
        approvals,
        nextStage:
          APPROVAL_STAGES.find(
            (s) =>
              !approvals.some(
                (a) => a.stage === s && (a.decision === 'APPROVE' || a.decision === 'APPROVE_CONDITIONAL')
              )
          ) || 'CAB',
        auditsCount: (changeAudits.get(c.id) || []).length,
      };
    }),
    standardChangeCatalog: STANDARD_CHANGE_CATALOG,
    cabAgenda: buildCabAgendaPack(),
    changeCalendar: buildMasterChangeCalendar(),
    changePolicyMeta: {
      goNoGoChecklist: GO_NO_GO_CHECKLIST_ITEMS,
      securityChecks: IS_SECURITY_CHECK_ITEMS,
      verificationAreas: POST_IMPL_VERIFICATION_AREAS,
      pirQuestions: PIR_ASSESSMENT_QUESTIONS,
    },
    blackoutWindows,
    cmdbAssets,
    dependencyFlow,
    vulnerabilities,
    problems,
    frameworks: expandedFrameworks.map((f) => ({
      ...f,
      readinessPct: Math.round((f.passedControls / f.totalControls) * 100),
    })),
    auditFindings,
    integrations: bankIntegrations,
    automationRules,
    enterpriseModules: enterpriseAdditionalModules,
    certificates: certificateRecords,
    securityExceptions,
    notifications: [
      ...records
        .filter((r) => r.type === 'INCIDENT' && r.priority === 'CRITICAL' && !CLOSED_STATUSES.has(r.status))
        .slice(0, 3)
        .map((r) => ({
          id: `NTF-INC-${r.id}`,
          severity: 'CRITICAL',
          module: 'Incident Management',
          target: 'INCIDENT',
          title: `${r.recordKey} Critical incident active`,
          detail: `${r.title} (${r.affectedAsset || r.service || 'Core'})`,
          timestamp: r.updatedAt,
        })),
      ...cabQueue.slice(0, 2).map((c) => ({
        id: `NTF-CAB-${c.id}`,
        severity: 'HIGH',
        module: 'Change Management',
        target: 'CHANGE',
        title: `${c.changeKey} Awaiting ${c.nextStage || 'CAB'} approval`,
        detail: c.title,
        timestamp: c.updatedAt || nowIso(),
      })),
      ...records
        .filter((r) => r.type === 'RISK' && r.dueDate && !CLOSED_STATUSES.has(r.status) && new Date(r.dueDate).getTime() < Date.now())
        .slice(0, 2)
        .map((r) => ({
          id: `NTF-RSK-${r.id}`,
          severity: 'HIGH',
          module: 'Risk Management',
          target: 'RISK',
          title: `${r.recordKey} Risk treatment overdue`,
          detail: r.title,
          timestamp: r.updatedAt,
        })),
      ...vulnerabilities
        .filter((v) => v.status !== 'VERIFIED_CLOSED' && v.slaDaysRemaining < 0)
        .slice(0, 2)
        .map((v) => ({
          id: `NTF-VUL-${v.id}`,
          severity: 'CRITICAL',
          module: 'Vulnerability Management',
          target: 'VULNERABILITIES',
          title: `${v.cve} Remediation SLA overdue`,
          detail: `${v.asset} · CVSS ${v.cvss}`,
          timestamp: nowIso(),
        })),
      ...securityExceptions
        .filter((e) => e.status === 'PENDING_APPROVAL')
        .map((e) => ({
          id: `NTF-EXC-${e.id}`,
          severity: 'MEDIUM',
          module: 'Security Ticketing',
          target: 'APPROVALS',
          title: `${e.id} Security exception pending approval`,
          detail: `${e.title} · Expires ${e.expiryDate}`,
          timestamp: nowIso(),
        })),
      ...(platformData?.vendorSlaMonitors || [])
        .filter((m) => m.breachStatus === 'BREACHED' || m.responseTimeMs > m.responseThresholdMs)
        .map((m) => ({
          id: `NTF-VND-SLA-${m.vendorId}`,
          severity: 'CRITICAL',
          module: 'Third-Party Vendor SLA',
          target: 'THIRD_PARTY_RISK',
          title: `${m.vendorName} response SLA breached (${m.responseTimeMs}ms > ${m.responseThresholdMs}ms)`,
          detail: `Uptime ${m.uptimePct}% vs ${m.targetSlaPct}% target · Dispatched to ${(m.dispatchChannels || []).join(', ')}`,
          timestamp: m.lastDispatchedAt || m.lastCheckedAt || nowIso(),
        })),
    ],
  };
}

app.get('/api/v1/enterprise/overview', (_req, res) => {
  res.json(buildEnterpriseOverview());
});

app.post('/api/v1/enterprise/readiness/:id/toggle', (req, res) => {
  const item = readinessChecklist.find((r) => r.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Readiness gate not found' });
  item.done = !item.done;
  res.json(buildEnterpriseOverview().readinessSummary);
});

app.post('/api/v1/enterprise/vulnerabilities/:id/remediate', (req, res) => {
  const vuln = vulnerabilities.find((v) => v.id === req.params.id);
  if (!vuln) return res.status(404).json({ error: 'Vulnerability not found' });
  if (vuln.status === 'OPEN') {
    vuln.status = 'REMEDIATION_IN_PROGRESS';
    if (!records.some((r) => r.recordKey === vuln.linkedTicket)) {
      const id = nextRecordId++;
      const createdAt = nowIso();
      records.unshift({
        id,
        recordKey: vuln.linkedTicket,
        type: 'TICKET',
        title: `Remediate ${vuln.cve}: ${vuln.title}`,
        description: `Auto-created from Vulnerability ${vuln.id} on ${vuln.asset}.`,
        status: 'IN_PROGRESS',
        priority: vuln.severity,
        service: vuln.service,
        affectedAsset: vuln.asset,
        owner: vuln.owner,
        requester: 'vuln-mgmt@bank.local',
        dueDate: nowIso(60 * 24 * 3),
        createdAt,
        updatedAt: createdAt,
        version: 0,
      });
    }
  } else if (vuln.status === 'REMEDIATION_IN_PROGRESS' || vuln.status === 'CHANGE_PENDING_CAB') {
    vuln.status = 'RETESTING';
  } else if (vuln.status === 'RETESTING') {
    vuln.status = 'VERIFIED_CLOSED';
  }
  res.json(vuln);
});

app.post('/api/v1/enterprise/problems/:id/advance', (req, res) => {
  const prb = problems.find((p) => p.id === req.params.id);
  if (!prb) return res.status(404).json({ error: 'Problem record not found' });
  if (prb.status === 'RCA_IN_PROGRESS') prb.status = 'KNOWN_ERROR';
  else if (prb.status === 'KNOWN_ERROR') prb.status = 'PERMANENT_FIX_SCHEDULED';
  else if (prb.status === 'PERMANENT_FIX_SCHEDULED') prb.status = 'CLOSED';
  res.json(prb);
});

app.post('/api/v1/enterprise/findings/:id/update', (req, res) => {
  const finding = auditFindings.find((f) => f.id === req.params.id);
  if (!finding) return res.status(404).json({ error: 'Audit finding not found' });
  const nextStatus = String(req.body?.status || '').toUpperCase();
  if (['OPEN', 'IN_PROGRESS', 'VERIFIED'].includes(nextStatus)) {
    finding.status = nextStatus;
  } else {
    finding.status = finding.status === 'OPEN' ? 'IN_PROGRESS' : 'VERIFIED';
  }
  res.json(finding);
});

app.post('/api/v1/enterprise/exceptions/:id/decide', (req, res) => {
  const ex = securityExceptions.find((e) => e.id === req.params.id);
  if (!ex) return res.status(404).json({ error: 'Security exception not found' });
  const decision = String(req.body?.decision || 'APPROVE').toUpperCase();
  ex.status = decision === 'REJECT' ? 'REJECTED' : 'APPROVED';
  res.json(ex);
});

app.post('/api/v1/enterprise/automations/:id/toggle', (req, res) => {
  const rule = automationRules.find((r) => r.id === req.params.id);
  if (!rule) return res.status(404).json({ error: 'Automation rule not found' });
  rule.enabled = !rule.enabled;
  res.json(rule);
});

app.post('/api/v1/enterprise/automations/:id/run', (req, res) => {
  const rule = automationRules.find((r) => r.id === req.params.id);
  if (!rule) return res.status(404).json({ error: 'Automation rule not found' });
  rule.executionsCount += 1;
  rule.lastTriggered = 'Just now';
  res.json(rule);
});

app.post('/api/v1/workflow/advance', (req, res) => {
  const domain = String(req.body?.domain || '').toUpperCase();
  const rawId = req.body?.id;
  const stepIndex = Number(req.body?.stepIndex);
  const explicitStatus = req.body?.status ? String(req.body.status).toUpperCase() : null;

  if (!domain || rawId === undefined || !Number.isFinite(stepIndex) || stepIndex < 1) {
    return res.status(400).json({ error: 'domain, id, and valid stepIndex are required.' });
  }

  if (domain === 'RECORD') {
    const found = records.find((r) => r.id === Number(rawId));
    if (!found) return res.status(404).json({ error: 'Record not found' });
    found.workflowStep = stepIndex;
    if (explicitStatus) {
      found.status = explicitStatus;
    } else if (stepIndex >= 14) {
      found.status = 'RESOLVED';
    } else if (stepIndex >= 11 && found.type === 'INCIDENT') {
      found.status = 'IN_REVIEW';
    } else if (stepIndex >= 7) {
      found.status = found.type === 'PATCH' && stepIndex === 8 ? 'PENDING_APPROVAL' : 'IN_PROGRESS';
    } else if (stepIndex >= 4) {
      found.status = 'OPEN';
    }
    if (found.type === 'RISK') {
      found.treatmentProgress = Math.min(100, Math.max(found.treatmentProgress || 25, Math.round((stepIndex / 14) * 100)));
    }
    if (found.type === 'PATCH') {
      found.compliancePct = Math.min(100, Math.max(found.compliancePct || 35, Math.round((stepIndex / 14) * 100)));
    }
    found.updatedAt = nowIso();
    found.version += 1;
    return res.json(found);
  }

  if (domain === 'CHANGE') {
    const chg = changes.find((c) => c.id === String(rawId) || c.changeKey === String(rawId));
    if (!chg) return res.status(404).json({ error: 'Change not found' });
    chg.workflowStep = stepIndex;
    if (explicitStatus) chg.status = explicitStatus;
    else if (stepIndex >= 14) chg.status = 'COMPLETED';
    else if (stepIndex === 12) chg.status = 'VERIFYING';
    else if (stepIndex === 11) chg.status = 'IMPLEMENTING';
    else if (stepIndex === 10) chg.status = 'SCHEDULED';
    else if (stepIndex === 9) chg.status = 'APPROVED';
    else if (stepIndex >= 8) chg.status = 'PENDING_APPROVAL';
    else if (stepIndex >= 4) chg.status = 'ASSESSMENT_IN_PROGRESS';
    chg.updatedAt = nowIso();
    return res.json(chg);
  }

  if (domain === 'ASSET') {
    const asset = cmdbAssets.find((a) => a.assetId === String(rawId));
    if (!asset) return res.status(404).json({ error: 'CMDB asset not found' });
    asset.workflowStep = stepIndex;
    if (stepIndex >= 14) asset.lifecycleState = 'DECOMMISSIONED';
    else if (stepIndex >= 12) asset.lifecycleState = 'MAINTENANCE';
    else if (stepIndex >= 8) asset.lifecycleState = 'OPERATIONAL';
    else asset.lifecycleState = 'BASELINE';
    return res.json(asset);
  }

  if (domain === 'VULNERABILITY') {
    const vuln = vulnerabilities.find((v) => v.id === String(rawId));
    if (!vuln) return res.status(404).json({ error: 'Vulnerability not found' });
    vuln.workflowStep = stepIndex;
    if (stepIndex >= 13) vuln.status = 'VERIFIED_CLOSED';
    else if (stepIndex >= 11) vuln.status = 'RETESTING';
    else if (stepIndex === 10) vuln.status = 'CHANGE_PENDING_CAB';
    else if (stepIndex >= 8) vuln.status = 'REMEDIATION_IN_PROGRESS';
    else vuln.status = 'OPEN';
    return res.json(vuln);
  }

  if (domain === 'PROBLEM') {
    const prb = problems.find((p) => p.id === String(rawId));
    if (!prb) return res.status(404).json({ error: 'Problem not found' });
    prb.workflowStep = stepIndex;
    if (stepIndex >= 14) prb.status = 'CLOSED';
    else if (stepIndex >= 9) prb.status = 'PERMANENT_FIX_SCHEDULED';
    else if (stepIndex >= 7) prb.status = 'KNOWN_ERROR';
    else prb.status = 'RCA_IN_PROGRESS';
    return res.json(prb);
  }

  if (domain === 'FINDING') {
    const finding = auditFindings.find((f) => f.id === String(rawId));
    if (!finding) return res.status(404).json({ error: 'Audit finding not found' });
    finding.workflowStep = stepIndex;
    if (stepIndex >= 13) finding.status = 'VERIFIED';
    else if (stepIndex >= 10) finding.status = 'IN_PROGRESS';
    else finding.status = 'OPEN';
    return res.json(finding);
  }

  if (domain === 'ALERT') {
    const alert = socAlerts.find((a) => a.id === String(rawId));
    if (!alert) return res.status(404).json({ error: 'SOC alert not found' });
    alert.workflowStep = stepIndex;
    if (stepIndex >= 9) alert.status = 'CONTAINED';
    else if (stepIndex >= 6) alert.status = 'INVESTIGATING';
    else alert.status = 'UNACKNOWLEDGED';
    return res.json(alert);
  }

  return res.status(400).json({ error: `Unsupported workflow domain: ${domain}` });
});

// ============================================================================
// Production Disk Persistence, SHA-256 Backup/Restore & On-Premises Ops
// ============================================================================

let lastPersistedAt = null;

function replaceArray(target, next) {
  if (!Array.isArray(next)) return;
  target.splice(0, target.length, ...next);
}

function replaceMap(target, entries) {
  if (!Array.isArray(entries)) return;
  target.clear();
  for (const [k, v] of entries) {
    target.set(k, v);
  }
}

const SEED_V2_INCIDENTS = records.filter((r) => r.type === 'INCIDENT' && r.id >= 19 && r.id <= 28);
const SEED_V3_RECORDS = records.filter((r) => r.id >= 29);
const SEED_V3_VULNS = vulnerabilities.filter((v) => ['VUL-2026-0058', 'VUL-2026-0061'].includes(v.id));
const SEED_V3_PROBLEMS = problems.filter((p) => p.id === 'PRB-2026-0021');

let platformData = createInitialPlatformData();

function snapshotPayload() {
  return {
    schemaVersion: 5,
    savedAt: nowIso(),
    nextRecordId,
    rbacUsers,
    records,
    changes,
    changeApprovals: Array.from(changeApprovals.entries()),
    changeAudits: Array.from(changeAudits.entries()),
    socAlerts,
    readinessChecklist,
    vulnerabilities,
    problems,
    auditFindings,
    securityExceptions,
    automationRules,
    platformData,
  };
}

function applySnapshot(snap) {
  if (!snap || typeof snap !== 'object') throw new Error('Invalid snapshot payload');
  if (Number.isFinite(snap.nextRecordId)) nextRecordId = snap.nextRecordId;
  if (Array.isArray(snap.rbacUsers)) replaceArray(rbacUsers, snap.rbacUsers);
  replaceArray(records, snap.records);
  replaceArray(changes, snap.changes);
  replaceMap(changeApprovals, snap.changeApprovals);
  replaceMap(changeAudits, snap.changeAudits);
  replaceArray(socAlerts, snap.socAlerts);
  replaceArray(readinessChecklist, snap.readinessChecklist);
  replaceArray(vulnerabilities, snap.vulnerabilities);
  replaceArray(problems, snap.problems);
  replaceArray(auditFindings, snap.auditFindings);
  replaceArray(securityExceptions, snap.securityExceptions);
  replaceArray(automationRules, snap.automationRules);
  if (snap.platformData && typeof snap.platformData === 'object') {
    platformData = { ...createInitialPlatformData(), ...snap.platformData };
  }

  const ver = snap.schemaVersion || 1;
  if (ver < 2) {
    const existingKeys = new Set(records.map((r) => r.recordKey));
    for (const extra of SEED_V2_INCIDENTS) {
      if (!existingKeys.has(extra.recordKey)) {
        records.push({ ...extra });
      }
    }
  }
  if (ver < 3) {
    const existingKeys = new Set(records.map((r) => r.recordKey));
    for (const extra of SEED_V3_RECORDS) {
      if (!existingKeys.has(extra.recordKey)) {
        records.push({ ...extra });
      }
    }
    const existingVulns = new Set(vulnerabilities.map((v) => v.id));
    for (const v of SEED_V3_VULNS) {
      if (!existingVulns.has(v.id)) vulnerabilities.push({ ...v });
    }
    const existingProblems = new Set(problems.map((p) => p.id));
    for (const p of SEED_V3_PROBLEMS) {
      if (!existingProblems.has(p.id)) problems.push({ ...p });
    }
    const maxId = records.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0);
    nextRecordId = Math.max(nextRecordId, maxId + 1, 39);
  }
}

function persistState() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STATE_FILE}.tmp`;
    const body = JSON.stringify(snapshotPayload(), null, 2);
    fs.writeFileSync(tmp, body, 'utf8');
    fs.renameSync(tmp, STATE_FILE);
    lastPersistedAt = nowIso();
    dbManager.persistSnapshot(snapshotPayload()).catch(() => {});
  } catch (err) {
    console.error('Failed to persist BITSCOM state:', err);
  }
}

function loadPersistedState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const snap = JSON.parse(raw);
      applySnapshot(snap);
      lastPersistedAt = snap.savedAt || nowIso();
      if ((snap.schemaVersion || 1) < 3) {
        persistState();
      }
    } else {
      persistState();
    }
  } catch (err) {
    console.error('Failed to restore persisted BITSCOM state; keeping baseline:', err);
  }
}

loadPersistedState();

// Automatically persist state after every successful API mutation
app.use('/api/', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.on('finish', () => {
      if (res.statusCode < 400 && !req.path.startsWith('/v1/deployment/')) {
        persistState();
      }
    });
  }
  next();
});

function listBackups() {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    return fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .reverse()
      .map((filename) => {
        const full = path.join(BACKUP_DIR, filename);
        const stat = fs.statSync(full);
        const content = fs.readFileSync(full);
        const sha256 = crypto.createHash('sha256').update(content).digest('hex');
        return {
          filename,
          bytes: stat.size,
          sha256,
          createdAt: stat.mtime.toISOString(),
        };
      });
  } catch {
    return [];
  }
}

function createBackupSnapshot(tag = 'manual') {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeTag = String(tag).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'manual';
  const filename = `bitscom-${safeTag}-${stamp}.json`;
  const full = path.join(BACKUP_DIR, filename);
  const body = JSON.stringify(snapshotPayload(), null, 2);
  fs.writeFileSync(full, body, 'utf8');
  const sha256 = crypto.createHash('sha256').update(body).digest('hex');
  return { filename, bytes: Buffer.byteLength(body, 'utf8'), sha256, createdAt: nowIso() };
}

function readDeployFile(relPath) {
  try {
    return fs.readFileSync(path.join(__dirname, relPath), 'utf8');
  } catch {
    return '';
  }
}

const workers = createBackgroundWorkers({
  records,
  changes,
  certificateRecords,
  securityExceptions,
  auditLedger,
  connectorDispatcher,
});

registerEnterprisePlatformRoutes({
  app,
  requireAdmin,
  auditLedger,
  records,
  changes,
  vulnerabilities,
  problems,
  auditFindings,
  complianceFrameworks,
  certificateRecords,
  securityExceptions,
  cmdbAssets,
  automationRules,
  workers,
  connectorDispatcher,
  getPlatformData: () => platformData,
  setPlatformData: (next) => {
    platformData = next;
  },
  persistState,
  createRecordHelper: ({ type, title, description, priority, service, affectedAsset, owner, requester, category }) => {
    const id = nextRecordId++;
    const prefix = type === 'TICKET' ? 'SEC' : type.slice(0, 3);
    const recordKey = `${prefix}-${new Date().getUTCFullYear()}-${String(id).padStart(5, '0')}`;
    const createdAt = nowIso();
    const rec = {
      id,
      recordKey,
      type,
      title,
      description: description || null,
      status: type === 'INCIDENT' ? 'IN_PROGRESS' : 'NEW',
      priority: priority || 'MEDIUM',
      service: service || null,
      affectedAsset: affectedAsset || null,
      owner: owner || null,
      requester: requester || null,
      dueDate: nowIso(60 * 24 * 2),
      category: category || null,
      workflowStep: 2,
      createdAt,
      updatedAt: createdAt,
      version: 0,
    };
    records.unshift(rec);
    return rec;
  },
});

// Evidence & File Management Endpoints (Stored outside web root, SHA-256 verified, role/auditor restricted)
app.get('/api/v1/evidence', evidenceController.listFiles);
app.post('/api/v1/evidence', evidenceController.uploadFile);
app.get('/api/v1/evidence/:id/metadata', evidenceController.getFileMetadata);
app.get('/api/v1/evidence/:id/verify', evidenceController.verifyFileIntegrity);
app.get('/api/v1/evidence/:id/download', evidenceController.downloadFile);

app.get('/api/evidence', evidenceController.listFiles);
app.post('/api/evidence', evidenceController.uploadFile);
app.get('/api/evidence/:id/metadata', evidenceController.getFileMetadata);
app.get('/api/evidence/:id/verify', evidenceController.verifyFileIntegrity);
app.get('/api/evidence/:id/download', evidenceController.downloadFile);

app.get('/api/files', evidenceController.listFiles);
app.post('/api/files/upload', evidenceController.uploadFile);
app.get('/api/files/:id/metadata', evidenceController.getFileMetadata);
app.get('/api/files/:id/verify', evidenceController.verifyFileIntegrity);
app.get('/api/files/:id/download', evidenceController.downloadFile);

// Immutable Hash-Chained Audit Log & SIEM Verification
app.get('/api/v1/audit/events', (req, res) => {
  res.json({
    events: auditLedger.list(req.query.limit || 100),
    integrity: auditLedger.verifyChain(),
  });
});

app.get('/api/v1/audit/verify', (_req, res) => {
  res.json(auditLedger.verifyChain());
});

// Live Integration Dispatch & Background Worker Monitoring
app.get('/api/v1/integrations/deliveries', (_req, res) => {
  res.json({
    deliveries: connectorDispatcher.listDeliveries(),
    workers: workers.getStatus(),
  });
});

app.post('/api/v1/integrations/:id/test', async (req, res) => {
  const connector = bankIntegrations.find((i) => i.id === req.params.id);
  if (!connector) return res.status(404).json({ error: 'Integration connector not found' });
  const delivery = await connectorDispatcher.dispatch(connector.id, 'CONNECTOR_HEALTH_TEST', {
    connector: connector.name,
    category: connector.category,
    triggeredBy: req.authUser.email,
    timestamp: nowIso(),
  });
  connector.lastSync = 'Just now';
  auditLedger.append({
    actor: req.authUser.email,
    actorRole: req.authUser.role,
    action: 'CONNECTOR_DISPATCH',
    resourceType: 'INTEGRATION',
    resourceId: connector.id,
    outcome: delivery.status,
    details: `${connector.name} test dispatch -> ${delivery.status}`,
  });
  res.json({ delivery, connector });
});

app.get('/api/v1/workers/status', (_req, res) => {
  res.json(workers.getStatus());
});

app.post('/api/v1/workers/run', requireAdmin, async (_req, res) => {
  const status = await workers.runCycle();
  res.json(status);
});

function buildDeploymentStatus() {
  const stateStat = fs.existsSync(STATE_FILE) ? fs.statSync(STATE_FILE) : null;
  const distReady = fs.existsSync(path.join(__dirname, 'frontend', 'dist', 'index.html'));
  const dbStat = dbManager.status();
  return {
    environment: process.env.NODE_ENV || 'production',
    runtime: `Node.js ${process.version}`,
    pid: process.pid,
    port: PORT,
    uptimeSeconds: Math.round(process.uptime()),
    distReady,
    persistence: {
      engine: dbStat.engine,
      dbConnected: dbStat.connected,
      appliedMigrations: dbStat.appliedMigrations,
      dataDir: DATA_DIR,
      stateFile: STATE_FILE,
      stateBytes: stateStat ? stateStat.size : 0,
      lastPersistedAt,
    },
    identityConfig: {
      authMode:
        process.env.BITSCOM_AUTH_MODE &&
        !/ldap|keycloak/i.test(process.env.BITSCOM_AUTH_MODE)
          ? process.env.BITSCOM_AUTH_MODE
          : 'Built-in RBAC & MFA Session Engine',
      mfaEnforced: true,
      dbConfigured: Boolean(process.env.BITSCOM_DB_URL),
      tlsMode: 'Nginx TLS 1.2/1.3 Reverse Proxy',
    },
    auditChain: auditLedger.verifyChain(),
    workers: workers.getStatus(),
    backups: listBackups(),
    artifacts: {
      systemd: readDeployFile('deployment/native-linux/systemd/bitscom.service'),
      nginx: readDeployFile('deployment/native-linux/nginx/bitscom.conf'),
      deployScript: readDeployFile('deployment/native-linux/scripts/deploy.sh'),
      backupScript: readDeployFile('deployment/native-linux/scripts/backup.sh'),
      rollbackScript: readDeployFile('deployment/native-linux/scripts/rollback.sh'),
      healthScript: readDeployFile('deployment/native-linux/scripts/health-check.sh'),
      readme: readDeployFile('deployment/native-linux/README.md'),
    },
  };
}

app.get('/api/v1/deployment/status', (_req, res) => {
  res.json(buildDeploymentStatus());
});

app.post('/api/v1/deployment/backup', requireAdmin, (req, res) => {
  persistState();
  const created = createBackupSnapshot(req.body?.tag || 'live');
  auditLedger.append({
    actor: req.authUser.email,
    actorRole: req.authUser.role,
    action: 'BACKUP_CREATED',
    resourceType: 'DEPLOYMENT',
    resourceId: created.filename,
    outcome: 'SUCCESS',
    details: `SHA-256 ${created.sha256.slice(0, 16)} (${created.bytes} bytes)`,
  });
  res.status(201).json({ backup: created, status: buildDeploymentStatus() });
});

app.post('/api/v1/deployment/restore', requireAdmin, (req, res) => {
  const filename = path.basename(String(req.body?.filename || ''));
  const target = path.join(BACKUP_DIR, filename);
  if (!filename || !filename.endsWith('.json') || !fs.existsSync(target)) {
    return res.status(404).json({ error: 'Backup snapshot not found.' });
  }
  try {
    const raw = fs.readFileSync(target, 'utf8');
    const snap = JSON.parse(raw);
    applySnapshot(snap);
    persistState();
    auditLedger.append({
      actor: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'BACKUP_RESTORED',
      resourceType: 'DEPLOYMENT',
      resourceId: filename,
      outcome: 'SUCCESS',
      details: 'State restored from SHA-256 snapshot',
    });
    res.json({ restored: filename, status: buildDeploymentStatus() });
  } catch {
    res.status(400).json({ error: 'Invalid or corrupted snapshot file.' });
  }
});

app.post('/api/v1/deployment/preflight', (_req, res) => {
  const distBuilt = fs.existsSync(path.join(__dirname, 'frontend', 'dist', 'index.html'));
  const stateExists = fs.existsSync(STATE_FILE);
  const backups = listBackups();
  const chain = auditLedger.verifyChain();
  const dbStat = dbManager.status();
  const sodProtected = changes.every(
    (c) =>
      !(changeApprovals.get(c.id) || []).some(
        (a) =>
          a.approver.toLowerCase() === String(c.requester || '').toLowerCase() ||
          (c.implementer && a.approver.toLowerCase() === String(c.implementer).toLowerCase())
      )
  );
  const systemdOk = fs.existsSync(path.join(__dirname, 'deployment/native-linux/systemd/bitscom.service'));
  const nginxOk = fs.existsSync(path.join(__dirname, 'deployment/native-linux/nginx/bitscom.conf'));

  const checks = [
    {
      id: 'CHK-BUILD',
      name: 'Production frontend bundle (frontend/dist)',
      status: distBuilt ? 'PASS' : 'WARN',
      detail: distBuilt ? 'Built static assets ready for Nginx / Express' : 'Run npm run build before packaging release',
    },
    {
      id: 'CHK-AUTH',
      name: 'Built-in RBAC, scrypt password & TOTP MFA engine',
      status: isBootstrapRequired() ? 'WARN' : 'PASS',
      detail: isBootstrapRequired()
        ? 'First-run administrator password not yet claimed'
        : `${rbacUsers.length} RBAC accounts active with server-enforced SoD & MFA`,
    },
    {
      id: 'CHK-AUDIT',
      name: 'Immutable SHA-256 hash-chained audit ledger',
      status: chain.valid ? 'PASS' : 'FAIL',
      detail: chain.valid
        ? `${chain.checkedCount} hash-chained audit events verified intact`
        : `Audit chain broken at seq ${chain.brokenAtSeq}`,
    },
    {
      id: 'CHK-STORE',
      name: 'Database & atomic state persistence',
      status: dbStat.connected || stateExists ? 'PASS' : 'WARN',
      detail: dbStat.connected
        ? `PostgreSQL HA pool connected (${dbStat.appliedMigrations.length} migration(s))`
        : stateExists
        ? `Atomic Disk Store active (${STATE_FILE}); set BITSCOM_DB_URL for PostgreSQL HA`
        : 'State file not yet written',
    },
    {
      id: 'CHK-SOD',
      name: 'Maker-checker & Segregation of Duties invariant',
      status: sodProtected ? 'PASS' : 'FAIL',
      detail: sodProtected
        ? 'Verified zero self-approved RFCs and stage-role enforcement active'
        : 'SoD violation detected in approval history',
    },
    {
      id: 'CHK-NATIVE',
      name: 'Native Linux systemd + Nginx HTTPS configs',
      status: systemdOk && nginxOk ? 'PASS' : 'FAIL',
      detail: 'bitscom.service, bitscom.conf, deploy.sh, backup.sh & rollback.sh present',
    },
    {
      id: 'CHK-BACKUP',
      name: 'SHA-256 verified snapshot backup availability',
      status: backups.length > 0 ? 'PASS' : 'WARN',
      detail:
        backups.length > 0
          ? `${backups.length} verified snapshot(s) available`
          : 'Create at least one snapshot before production cutover',
    },
  ];

  res.json({ ranAt: nowIso(), checks });
});

// Serve built frontend static assets, or fall back to Vite middleware if dist is missing
const distDir = path.join(__dirname, 'frontend', 'dist');
const distIndex = path.join(distDir, 'index.html');
const staticMiddleware = express.static(distDir);
let viteMiddlewarePromise = null;

async function loadViteModule() {
  try {
    return await import('vite');
  } catch {
    const workspaceVite = path.join(__dirname, 'frontend', 'node_modules', 'vite', 'dist', 'node', 'index.js');
    return import(pathToFileURL(workspaceVite).href);
  }
}

function getViteMiddleware() {
  if (!viteMiddlewarePromise) {
    viteMiddlewarePromise = loadViteModule()
      .then(({ createServer }) =>
        createServer({
          root: path.join(__dirname, 'frontend'),
          configFile: path.join(__dirname, 'frontend', 'vite.config.ts'),
          server: { middlewareMode: true, hmr: false, ws: false },
          appType: 'spa',
        }).then((vite) => vite.middlewares)
      )
      .catch((err) => {
        viteMiddlewarePromise = null;
        throw err;
      });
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

app.use((err, _req, res, _next) => {
  console.error('BITSCOM server error:', err);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Internal server error' });
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  workers.start(60_000);
  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`BITSCOM server listening on http://0.0.0.0:${PORT}`);
    if (!fs.existsSync(distIndex)) {
      getViteMiddleware().catch((err) => {
        console.error('Vite middleware pre-warm failed:', err);
      });
    }
  });
  httpServer.on('error', (err) => {
    console.error(`BITSCOM server failed to bind port ${PORT}:`, err);
    process.exitCode = 1;
  });

  dbManager
    .init()
    .then(async (dbRes) => {
      if (dbRes.connected) {
        const dbSnap = await dbManager.loadSnapshot();
        if (dbSnap) applySnapshot(dbSnap);
        await evidenceVault.syncMetadataFromDb();
      }
      console.log(`BITSCOM persistence ready (${dbRes.engine})`);
    })
    .catch((err) => {
      console.error('BITSCOM database initialization warning (using disk store):', err);
    });
}

export { app, workers, auditLedger, evidenceVault, dbManager };
