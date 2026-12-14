import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

const CLOSED = new Set(['CLOSED', 'RESOLVED', 'REJECTED', 'COMPLETED', 'VERIFIED_CLOSED', 'VERIFIED']);

const isoOffset = (days = 0, hours = 0) =>
  new Date(Date.now() + days * 86_400_000 + hours * 3_600_000).toISOString();

function computeVendorAuditEntryHash({
  seq,
  timestamp,
  eventType,
  actor,
  vendorName,
  inherentScore,
  residualScore,
  thresholdScore,
  overrideReason,
  prevHash,
}) {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        seq,
        timestamp,
        eventType,
        actor,
        vendorName,
        inherentScore,
        residualScore,
        thresholdScore,
        overrideReason: overrideReason || '',
        prevHash,
      })
    )
    .digest('hex');
}

function buildSeedVendorRiskAuditLog() {
  const t1 = isoOffset(-1, -4);
  const t2 = isoOffset(0, -3);
  const g1Prev = 'GENESIS-VENDOR-RISK-CHAIN';
  const g1Hash = computeVendorAuditEntryHash({
    seq: 1,
    timestamp: t1,
    eventType: 'RISK_CALCULATION',
    actor: 'risk-owner@bank.local',
    vendorName: 'National Telco USSD Gateway',
    inherentScore: 95,
    residualScore: 75,
    thresholdScore: 75,
    overrideReason: 'Baseline Q4 TPRM scoring calculation under NBE directive',
    prevHash: g1Prev,
  });
  const g2Hash = computeVendorAuditEntryHash({
    seq: 2,
    timestamp: t2,
    eventType: 'THRESHOLD_OVERRIDE',
    actor: 'ciso@bank.local',
    vendorName: 'Regional Card & ATM Processor',
    inherentScore: 81,
    residualScore: 58,
    thresholdScore: 70,
    overrideReason: 'Tightened critical threshold from 75 to 70 ahead of Q1 PCI-DSS bridge review',
    prevHash: g1Hash,
  });
  return [
    {
      id: 'VRA-0002',
      seq: 2,
      timestamp: t2,
      eventType: 'THRESHOLD_OVERRIDE',
      actor: 'ciso@bank.local',
      actorRole: 'IS Security Director',
      vendorName: 'Regional Card & ATM Processor',
      inherentScore: 81,
      residualScore: 58,
      thresholdScore: 70,
      previousThreshold: 75,
      tier: 'HIGH',
      overrideReason: 'Tightened critical threshold from 75 to 70 ahead of Q1 PCI-DSS bridge review',
      factorsSummary: 'PAN/Keys • Tier-0 • mTLS API • 2 findings • 99.4% SLA',
      prevHash: g1Hash,
      entryHash: g2Hash,
    },
    {
      id: 'VRA-0001',
      seq: 1,
      timestamp: t1,
      eventType: 'RISK_CALCULATION',
      actor: 'risk-owner@bank.local',
      actorRole: 'Risk Owner',
      vendorName: 'National Telco USSD Gateway',
      inherentScore: 95,
      residualScore: 75,
      thresholdScore: 75,
      previousThreshold: 75,
      tier: 'CRITICAL',
      overrideReason: 'Baseline Q4 TPRM scoring calculation under NBE directive',
      factorsSummary: 'Customer PII • Tier-1 • Legacy TLS • 3 findings • 98.2% SLA',
      prevHash: g1Prev,
      entryHash: g1Hash,
    },
  ];
}

export function createInitialPlatformData() {
  const vendorRiskAuditLog = buildSeedVendorRiskAuditLog();
  return {
    serviceCatalog: [
      {
        id: 'CAT-01',
        name: 'Firewall Rule & Partner ACL Request',
        category: 'Network Security',
        slaHours: 24,
        approvalRequired: true,
        approverRole: 'IS Security Officer',
        ownerTeam: 'Network Security',
        description: 'Request least-privilege FortiGate / DMZ ingress or egress rule with security review.',
      },
      {
        id: 'CAT-02',
        name: 'TLS / HSM Certificate Issuance & Renewal',
        category: 'Cryptography & PKI',
        slaHours: 12,
        approvalRequired: true,
        approverRole: 'IS Security Manager',
        ownerTeam: 'PKI Operations',
        description: 'Issue internal CA or SWIFT gateway certificate with automated expiry tracking.',
      },
      {
        id: 'CAT-03',
        name: 'Privileged Vault Account Onboarding',
        category: 'Identity & Access',
        slaHours: 16,
        approvalRequired: true,
        approverRole: 'IS Security Manager',
        ownerTeam: 'IAM Engineering',
        description: 'Onboard system or DBA account into PAM dual-custody password rotation.',
      },
      {
        id: 'CAT-04',
        name: 'Production Database Read-Only Audit Access',
        category: 'Database Governance',
        slaHours: 24,
        approvalRequired: true,
        approverRole: 'IS Security Director',
        ownerTeam: 'Database Operations',
        description: 'Time-bound masked read-only access for audit verification or incident triage.',
      },
      {
        id: 'CAT-05',
        name: 'Application Security & Architecture Review',
        category: 'DevSecOps',
        slaHours: 48,
        approvalRequired: true,
        approverRole: 'IS Security Officer',
        ownerTeam: 'AppSec Team',
        description: 'Pre-release security architecture and SAST/DAST sign-off for banking apps.',
      },
      {
        id: 'CAT-06',
        name: 'Third-Party Vendor Security Assessment',
        category: 'Vendor Risk',
        slaHours: 72,
        approvalRequired: true,
        approverRole: 'Risk Owner',
        ownerTeam: 'Vendor Risk',
        description: 'Initiate vendor due diligence, SOC 2 review, and external IPsec connectivity check.',
      },
    ],
    serviceRequests: [
      {
        id: 'REQ-2026-0411',
        catalogId: 'CAT-01',
        title: 'Whitelist SWIFT settlement backup IP on FGT-DMZ-01',
        requester: 'treasury-ops@bank.local',
        businessService: 'Payment Gateway',
        priority: 'HIGH',
        status: 'PENDING_APPROVAL',
        workOrderKey: 'WO-2026-114',
        assignedTeam: 'Network Security',
        slaDue: isoOffset(1),
        createdAt: isoOffset(-1),
      },
      {
        id: 'REQ-2026-0412',
        catalogId: 'CAT-02',
        title: 'Renew internal mutual-TLS cert for API-GW-PROD',
        requester: 'platform-eng@bank.local',
        businessService: 'Digital Banking',
        priority: 'MEDIUM',
        status: 'IN_PROGRESS',
        workOrderKey: 'WO-2026-115',
        assignedTeam: 'PKI Operations',
        slaDue: isoOffset(2),
        createdAt: isoOffset(-2),
      },
      {
        id: 'REQ-2026-0413',
        catalogId: 'CAT-03',
        title: 'Onboard CBS batch account cbs_eod_04 into PAM rotation',
        requester: 'db-ops-lead@bank.local',
        businessService: 'Core Banking',
        priority: 'HIGH',
        status: 'FULFILLED',
        workOrderKey: 'WO-2026-116',
        assignedTeam: 'IAM Engineering',
        slaDue: isoOffset(-1),
        createdAt: isoOffset(-4),
      },
    ],
    majorIncidents: [
      {
        id: 'MI-2026-004',
        incidentKey: 'INC-2026-00087',
        title: 'Digital Banking Mobile API Gateway Latency & Auth Degradation',
        severity: 'SEV-1',
        commander: 'director@bank.local',
        impactedChannels: ['Mobile Banking', 'Open Banking PSD2'],
        customerImpactPct: 14,
        status: 'WAR_ROOM_ACTIVE',
        pirStatus: 'PENDING',
        rootCause: 'Envoy upstream keepalive saturation under salary-day login burst.',
        lessonsLearned: 'Align upstream connection recycle threshold with K8s HPA scale-out.',
        correctiveAction: 'Deploy CHG-2026-C8D1024A and enforce pre-peak replica floor of 24 pods.',
        warRoomLog: [
          {
            id: 'WR-1',
            author: 'noc@bank.local',
            note: 'Bridge opened; WAF & API GW telemetry showing p99 spike to 1,850ms.',
            timestamp: isoOffset(0, -3),
          },
          {
            id: 'WR-2',
            author: 'sre-lead@bank.local',
            note: 'Applied HPA temporary floor (24 pods); p99 recovered to 145ms.',
            timestamp: isoOffset(0, -1),
          },
        ],
        openedAt: isoOffset(0, -4),
      },
      {
        id: 'MI-2026-003',
        incidentKey: 'INC-2026-00079',
        title: 'SWIFT Alliance Gateway Secondary HSM Signing Cert Warning',
        severity: 'SEV-2',
        commander: 'sec-officer@bank.local',
        impactedChannels: ['SWIFT Cross-Border Clearing'],
        customerImpactPct: 0,
        status: 'RESOLVED',
        pirStatus: 'COMPLETED',
        rootCause: 'Auto-renewal SCEP trigger missed secondary standby HSM slot.',
        lessonsLearned: 'Include secondary HSM keystore slot in 21-day PKI worker audit.',
        correctiveAction: 'Automated dual-slot certificate check enabled via INT-PKI.',
        warRoomLog: [
          {
            id: 'WR-3',
            author: 'payments-ops@bank.local',
            note: 'Rotated standby HSM signing certificate cleanly with zero settlement delay.',
            timestamp: isoOffset(-2),
          },
        ],
        openedAt: isoOffset(-2),
      },
    ],
    events: [
      {
        id: 'EVT-2026-881',
        source: 'FortiSIEM Collector',
        asset: 'CBS-DB-PROD-01',
        service: 'Core Banking',
        severity: 'CRITICAL',
        metric: 'DB Session Pool 94% utilization',
        status: 'ACTIVE',
        linkedIncident: 'INC-2026-00094',
        occurredAt: isoOffset(0, -1),
      },
      {
        id: 'EVT-2026-882',
        source: 'Infra Monitor',
        asset: 'AMQ-CORE-01',
        service: 'Integration Bus',
        severity: 'HIGH',
        metric: 'Dead-letter queue depth > 450 msgs',
        status: 'ACTIVE',
        linkedIncident: null,
        occurredAt: isoOffset(0, -2),
      },
      {
        id: 'EVT-2026-883',
        source: 'FortiGate DMZ',
        asset: 'FGT-DMZ-01',
        service: 'Network Security',
        severity: 'MEDIUM',
        metric: 'IPsec tunnel jitter 48ms on DR link',
        status: 'ACKNOWLEDGED',
        linkedIncident: null,
        occurredAt: isoOffset(0, -5),
      },
    ],
    releases: [
      {
        id: 'REL-2026-490',
        version: 'CBS Core v4.9.2',
        service: 'Core Banking',
        environment: 'Production',
        changeKey: 'CHG-2026-A1B2C3D4',
        securityGate: 'PASSED',
        sastScore: '0 Critical / 0 High',
        status: 'CAB_PENDING',
        targetDate: isoOffset(2).slice(0, 10),
        owner: 'Core Banking Release Lead',
      },
      {
        id: 'REL-2026-495',
        version: 'Mobile Banking API v12.4.0',
        service: 'Digital Banking',
        environment: 'Production',
        changeKey: 'CHG-2026-C8D1024A',
        securityGate: 'PASSED',
        sastScore: '0 Critical / 1 Medium',
        status: 'READY_FOR_DEPLOY',
        targetDate: isoOffset(1).slice(0, 10),
        owner: 'Digital Channels Engineering',
      },
      {
        id: 'REL-2026-498',
        version: 'Payment Switch HSM Adapter v7.4.1',
        service: 'Card & ATM Switching',
        environment: 'UAT',
        changeKey: 'CHG-2026-E2A94011',
        securityGate: 'HOLD',
        sastScore: 'Retesting PIN-block check',
        status: 'IN_TESTING',
        targetDate: isoOffset(5).slice(0, 10),
        owner: 'Payment Engineering',
      },
    ],
    regulatoryFrameworks: [
      { id: 'NBE_DIR', name: 'NBE Directives & Requirements', scope: 'National Bank Cybersecurity & Tech Risk', maturity: 4.1, passedControls: 54, totalControls: 60, status: 'REVIEW_DUE' },
      { id: 'INSA_STD', name: 'INSA Cybersecurity Requirements', scope: 'Critical Financial Infrastructure Protection', maturity: 3.9, passedControls: 43, totalControls: 50, status: 'AT_RISK' },
      { id: 'SWIFT_CSP', name: 'SWIFT Customer Security Programme (CSP)', scope: 'Cross-Border Payment Enclave', maturity: 4.4, passedControls: 29, totalControls: 32, status: 'REVIEW_DUE' },
      { id: 'ISO_27001', name: 'ISO/IEC 27001:2022', scope: 'Enterprise ISMS (93 Annex A Controls)', maturity: 4.6, passedControls: 86, totalControls: 93, status: 'COMPLIANT' },
      { id: 'NIST_CSF', name: 'NIST Cybersecurity Framework 2.0', scope: 'Govern / Identify / Protect / Detect / Respond / Recover', maturity: 4.0, passedControls: 91, totalControls: 108, status: 'AT_RISK' },
      { id: 'NIST_800_53', name: 'NIST SP 800-53 Rev 5', scope: 'Banking Security & Privacy Control Baseline', maturity: 4.2, passedControls: 142, totalControls: 160, status: 'COMPLIANT' },
      { id: 'CIS_V8', name: 'CIS Critical Security Controls v8', scope: 'Endpoint, Server, Network & IAM Hardening', maturity: 4.3, passedControls: 131, totalControls: 153, status: 'COMPLIANT' },
      { id: 'PCI_DSS', name: 'PCI-DSS v4.0', scope: 'Card Switching & Payment Gateway Scope', maturity: 4.7, passedControls: 248, totalControls: 264, status: 'COMPLIANT' },
      { id: 'COBIT_2019', name: 'COBIT 2019', scope: 'Enterprise IT Governance & BAI06 Change Control', maturity: 4.5, passedControls: 38, totalControls: 40, status: 'COMPLIANT' },
      { id: 'ITIL_V4', name: 'ITIL 4 Service Governance', scope: 'Incident, Problem, Change & Release Practices', maturity: 4.4, passedControls: 31, totalControls: 34, status: 'COMPLIANT' },
      { id: 'GDPR', name: 'GDPR / Data Privacy Controls', scope: 'Customer PII Protection, Masking & Retention', maturity: 4.2, passedControls: 27, totalControls: 31, status: 'COMPLIANT' },
    ],
    controlLibrary: [
      { id: 'CTRL-IAM-01', title: 'Enforce Phishing-Resistant / TOTP MFA on All Privileged & Governance Roles', owner: 'IAM Engineering', frameworks: ['NBE_DIR', 'INSA_STD', 'SWIFT_CSP', 'ISO_27001', 'PCI_DSS', 'NIST_800_53'], automatedCheck: true, lastResult: 'PASS', effectivenessPct: 98, lastTestedAt: isoOffset(0, -2) },
      { id: 'CTRL-CHG-02', title: 'Segregation of Duties & Multi-Stage CAB Approval Before Production Deploy', owner: 'Change Manager', frameworks: ['COBIT_2019', 'ITIL_V4', 'ISO_27001', 'NBE_DIR', 'PCI_DSS'], automatedCheck: true, lastResult: 'PASS', effectivenessPct: 100, lastTestedAt: isoOffset(0, -1) },
      { id: 'CTRL-CRP-03', title: 'TLS 1.2/1.3 Mutual Authentication on SWIFT & Clearing Endpoints', owner: 'Network Security', frameworks: ['SWIFT_CSP', 'PCI_DSS', 'INSA_STD', 'NIST_CSF', 'GDPR'], automatedCheck: true, lastResult: 'WARN', effectivenessPct: 86, lastTestedAt: isoOffset(-1) },
      { id: 'CTRL-VUL-04', title: 'Critical Vulnerability SLA (<= 15 Days External / <= 30 Days Internal Tier-0)', owner: 'Vulnerability Mgmt', frameworks: ['PCI_DSS', 'CIS_V8', 'ISO_27001', 'NIST_800_53', 'NBE_DIR'], automatedCheck: true, lastResult: 'WARN', effectivenessPct: 82, lastTestedAt: isoOffset(-1) },
      { id: 'CTRL-LOG-05', title: 'Immutable Hash-Chained Audit Logging Forwarded to Enterprise SIEM', owner: 'SOC Tier 2', frameworks: ['ISO_27001', 'NIST_CSF', 'PCI_DSS', 'NBE_DIR', 'INSA_STD', 'SWIFT_CSP'], automatedCheck: true, lastResult: 'PASS', effectivenessPct: 100, lastTestedAt: isoOffset(0, -1) },
      { id: 'CTRL-BCP-06', title: 'Immutable Offsite Backups & Verified RPO <= 15m on Core Banking', owner: 'Enterprise Resilience', frameworks: ['NBE_DIR', 'INSA_STD', 'ISO_27001', 'COBIT_2019', 'NIST_CSF'], automatedCheck: false, lastResult: 'PASS', effectivenessPct: 92, lastTestedAt: isoOffset(-3) },
      { id: 'CTRL-DLP-07', title: 'PAN & Customer PII Masking Across Non-Production Analytics Sandboxes', owner: 'Data Governance', frameworks: ['PCI_DSS', 'GDPR', 'ISO_27001', 'NIST_800_53'], automatedCheck: true, lastResult: 'WARN', effectivenessPct: 88, lastTestedAt: isoOffset(-2) },
      { id: 'CTRL-PAM-08', title: 'Automated Privileged Credential Rotation & Dual-Custody Vault Checkout', owner: 'IAM Engineering', frameworks: ['SWIFT_CSP', 'PCI_DSS', 'CIS_V8', 'NBE_DIR', 'INSA_STD'], automatedCheck: true, lastResult: 'WARN', effectivenessPct: 84, lastTestedAt: isoOffset(-1) },
    ],
    policies: [
      { id: 'POL-SEC-01', title: 'Enterprise Information Security & Acceptable Use Policy', owner: 'IS Security Director', version: 'v4.2', frameworks: ['ISO_27001', 'NBE_DIR', 'NIST_CSF'], status: 'PUBLISHED', attestationPct: 96, nextReview: '2027-03-01' },
      { id: 'POL-CHG-02', title: 'Production Change, CAB & Emergency Release Standard', owner: 'Change Manager', version: 'v3.1', frameworks: ['ITIL_V4', 'COBIT_2019', 'PCI_DSS'], status: 'PUBLISHED', attestationPct: 98, nextReview: '2027-02-15' },
      { id: 'POL-IAM-03', title: 'Identity, Privileged Access & Segregation of Duties Policy', owner: 'IAM Engineering', version: 'v2.8', frameworks: ['SWIFT_CSP', 'ISO_27001', 'NBE_DIR'], status: 'PUBLISHED', attestationPct: 94, nextReview: '2027-01-20' },
      { id: 'POL-CRP-04', title: 'Cryptographic Key, PKI & TLS Transport Standard', owner: 'Network Security', version: 'v2.4', frameworks: ['PCI_DSS', 'SWIFT_CSP', 'INSA_STD'], status: 'IN_REVIEW', attestationPct: 87, nextReview: '2026-12-22' },
      { id: 'POL-BCP-05', title: 'Business Continuity, DR Failover & Resilience Testing Policy', owner: 'Enterprise Resilience', version: 'v3.0', frameworks: ['NBE_DIR', 'INSA_STD', 'ISO_27001'], status: 'PUBLISHED', attestationPct: 92, nextReview: '2027-04-10' },
    ],
    rcsaAssessments: [
      { id: 'RCSA-2026-01', domain: 'Core Banking Settlement & GL', inherentScore: 20, controlEffectiveness: 88, residualScore: 8, appetiteThreshold: 10, status: 'WITHIN_APPETITE', owner: 'Head of Core Banking', nextReview: '2027-01-15' },
      { id: 'RCSA-2026-02', domain: 'Third-Party Clearing & Partner TLS', inherentScore: 20, controlEffectiveness: 62, residualScore: 15, appetiteThreshold: 10, status: 'ABOVE_APPETITE', owner: 'Network Security', nextReview: '2026-12-20' },
      { id: 'RCSA-2026-03', domain: 'Privileged Batch Credential Management', inherentScore: 16, controlEffectiveness: 70, residualScore: 12, appetiteThreshold: 10, status: 'ABOVE_APPETITE', owner: 'IAM Engineering', nextReview: '2026-12-28' },
      { id: 'RCSA-2026-04', domain: 'Mobile Banking API & Open Banking', inherentScore: 15, controlEffectiveness: 90, residualScore: 6, appetiteThreshold: 9, status: 'WITHIN_APPETITE', owner: 'Digital Channels', nextReview: '2027-02-01' },
    ],
    regulatoryCalendar: [
      { id: 'CAL-2026-01', title: 'SWIFT CSP 2026 Annual Independent Attestation', framework: 'SWIFT_CSP', dueDate: '2026-12-18', owner: 'Payment Security', status: 'IN_PROGRESS' },
      { id: 'CAL-2026-02', title: 'NBE Quarterly Technology Risk & Incident Submission', framework: 'NBE_DIR', dueDate: '2026-12-28', owner: 'IS Security Director', status: 'PENDING' },
      { id: 'CAL-2026-03', title: 'INSA Critical Infrastructure DR Exercise Evidence Filing', framework: 'INSA_STD', dueDate: '2027-01-18', owner: 'Enterprise Resilience', status: 'SCHEDULED' },
      { id: 'CAL-2026-04', title: 'PCI-DSS v4.0 Q4 ASV External Vulnerability Scan', framework: 'PCI_DSS', dueDate: '2026-12-20', owner: 'Vulnerability Mgmt', status: 'COMPLETED' },
    ],
    siemSources: [
      { id: 'SIEM-01', name: 'FortiSIEM Primary Collector', protocol: 'Syslog TLS 1.3', eps: 14200, status: 'INGESTING', lastEvent: 'Just now', events24h: 1248000 },
      { id: 'SIEM-02', name: 'FortiGate Perimeter Firewall Cluster', protocol: 'CEF / TLS', eps: 6850, status: 'INGESTING', lastEvent: '1m ago', events24h: 591800 },
      { id: 'SIEM-03', name: 'FortiWeb WAF (Mobile & Open Banking)', protocol: 'Syslog TLS', eps: 4120, status: 'INGESTING', lastEvent: 'Just now', events24h: 356000 },
      { id: 'SIEM-04', name: 'Oracle Database Activity Monitor (CBS)', protocol: 'DAM Audit Stream', eps: 2940, status: 'INGESTING', lastEvent: '2m ago', events24h: 254000 },
      { id: 'SIEM-05', name: 'Windows Endpoint EDR & AV Fleet', protocol: 'HTTPS Webhook', eps: 3280, status: 'INGESTING', lastEvent: '1m ago', events24h: 283400 },
      { id: 'SIEM-06', name: 'BITSCOM Built-in RBAC & MFA Audit Ledger', protocol: 'Hash-Chained JSON', eps: 185, status: 'INGESTING', lastEvent: 'Real-time', events24h: 15980 },
    ],
    threatIntel: [
      { id: 'TI-2026-01', indicator: '185.220.101.44 · Credential Stuffing ASN', category: 'Brute Force / ATO', targetService: 'Digital Banking', confidence: 96, tlp: 'TLP:AMBER', actionStatus: 'BLOCKED_ON_WAF', fraudLinked: true },
      { id: 'TI-2026-02', indicator: 'CVE-2026-18842 · ActiveMQ OpenWire Exploit Kit', category: 'RCE / Deserialization', targetService: 'Integration Bus', confidence: 92, tlp: 'TLP:RED', actionStatus: 'PATCH_ESCALATED', fraudLinked: false },
      { id: 'TI-2026-03', indicator: 'phish-cbs-treasury[.]com · Fake SWIFT Token Domain', category: 'Spearphishing / BEC', targetService: 'Payment Gateway', confidence: 98, tlp: 'TLP:AMBER', actionStatus: 'BLOCKED_DNS_EMAIL', fraudLinked: true },
      { id: 'TI-2026-04', indicator: 'Clone Mobile Banking APK v12.x Dropper', category: 'Mobile Banking Trojan', targetService: 'Mobile & USSD', confidence: 88, tlp: 'TLP:AMBER', actionStatus: 'MONITORING', fraudLinked: true },
    ],
    forensicCases: [
      { id: 'DFIR-2026-07', alertId: 'ALT-9041', title: 'Privileged Vault Break-Glass Impossible Travel Investigation', examiner: 'SOC Lead Analyst', custodianChain: 'EVD-DFIR-9041', status: 'CONTAINMENT_VERIFIED', workflowStep: 8, summary: 'Session token revoked; host memory image acquired and hashed cleanly.' },
      { id: 'DFIR-2026-08', alertId: 'ALT-9029', title: 'Treasury Workstation Unsigned PowerShell Macro Triage', examiner: 'Endpoint Forensics', custodianChain: 'EVD-DFIR-9029', status: 'EVIDENCE_PRESERVED', workflowStep: 10, summary: 'Host isolated on VLAN 99; disk triage bundle SHA-256 verified.' },
    ],
    awarenessCampaigns: [
      { id: 'AWR-01', name: 'Q4 Banking Spearphishing & BEC Simulation', audience: 'All 1,420 Bank Staff', completionPct: 91, passRatePct: 94, status: 'ACTIVE' },
      { id: 'AWR-02', name: 'SWIFT Operator Cyber Hygiene & Dual-Control Drill', audience: 'Treasury & Payment Ops (64)', completionPct: 100, passRatePct: 100, status: 'COMPLETED' },
      { id: 'AWR-03', name: 'OWASP API Security & Secure Coding Lab', audience: 'Engineering & DevSecOps (92)', completionPct: 84, passRatePct: 89, status: 'ACTIVE' },
    ],
    businessServices: [
      { id: 'SVC-CBS', name: 'Core Banking System (CBS)', tier: 'TIER-0', owner: 'Head of Core Banking', availabilityPct: 99.99, dependencies: ['FGT-DMZ-01', 'API-GW-PROD', 'AMQ-CORE-01', 'CBS-DB-PROD-01', 'SAN-COREDB-01'], status: 'HEALTHY' },
      { id: 'SVC-MOB', name: 'Mobile & Internet Banking', tier: 'TIER-0', owner: 'Digital Channels', availabilityPct: 99.96, dependencies: ['FGT-DMZ-01', 'API-GW-PROD', 'IAM-IDP-01', 'CBS-DB-PROD-01'], status: 'DEGRADED_LATENCY' },
      { id: 'SVC-USSD', name: 'USSD & Mobile Wallet Channel', tier: 'TIER-0', owner: 'Digital Channels', availabilityPct: 99.95, dependencies: ['FGT-DMZ-01', 'API-GW-PROD', 'AMQ-CORE-01', 'CBS-DB-PROD-01'], status: 'HEALTHY' },
      { id: 'SVC-PAY', name: 'SWIFT & EthSwitch Payment Gateway', tier: 'TIER-0', owner: 'Treasury Operations', availabilityPct: 99.99, dependencies: ['FGT-DMZ-01', 'SWIFT-GW-01', 'PAM-VAULT-01', 'SAN-COREDB-01'], status: 'HEALTHY' },
    ],
    firewallPolicies: [
      { id: 'FW-101', appliance: 'FGT-DMZ-01 (FortiGate)', ruleName: 'Internet -> FortiWeb WAF HTTPS Only', sourceZone: 'WAN-UNTRUST', destZone: 'DMZ-WAF', port: 'TLS/443', hits24h: 1842900, status: 'COMPLIANT', lastReviewed: '2026-12-01' },
      { id: 'FW-104', appliance: 'FGT-DMZ-01 (FortiGate)', ruleName: 'SWIFT Enclave Mutual-TLS Strict Egress', sourceZone: 'SWIFT-ENCLAVE', destZone: 'SWIFT-ALLIANCE', port: 'mTLS/443,48002', hits24h: 41200, status: 'COMPLIANT', lastReviewed: '2026-12-05' },
      { id: 'FW-109', appliance: 'FGT-DMZ-01 (FortiGate)', ruleName: 'Partner Clearing Legacy TLS 1.1 Fallback', sourceZone: 'PARTNER-IPSEC', destZone: 'PARTNER-API-01', port: 'TLS/443', hits24h: 3120, status: 'EXCEPTION_EXPIRING', lastReviewed: '2026-11-12' },
      { id: 'FW-112', appliance: 'FGT-CORE-01 (FortiGate)', ruleName: 'PAM Jump -> Core Oracle DB TNS Restricted', sourceZone: 'SEC-PAM', destZone: 'CORE-DB-ZONE', port: 'TCPS/2484', hits24h: 890, status: 'COMPLIANT', lastReviewed: '2026-12-03' },
    ],
    endpoints: [
      { id: 'EP-01', hostname: 'WIN-TREASURY-09', os: 'Windows 11 Enterprise 23H2', owner: 'Treasury Desk', edrStatus: 'HEALTHY', avSignatures: 'Current (2h ago)', bitlocker: true, isolated: false },
      { id: 'EP-02', hostname: 'WIN-TELLER-114', os: 'Windows 11 Pro 23H2', owner: 'Main Branch Ops', edrStatus: 'USB_BLOCKED', avSignatures: 'Current (1h ago)', bitlocker: true, isolated: false },
      { id: 'EP-03', hostname: 'PAM-VAULT-01', os: 'Windows Server 2022 Core', owner: 'IAM Engineering', edrStatus: 'HEALTHY', avSignatures: 'Current (1h ago)', bitlocker: true, isolated: false },
      { id: 'EP-04', hostname: 'CBS-APP-LNX-01', os: 'RHEL 9.2 Hardened', owner: 'Core Banking Ops', edrStatus: 'HEALTHY', avSignatures: 'Current (30m ago)', bitlocker: true, isolated: false },
    ],
    databaseGovernance: [
      { id: 'DB-01', instance: 'CBS-DB-PROD-01', engine: 'Oracle 19c RAC', damEnabled: true, tdeEncrypted: true, lastAccessReview: '2026-12-01', backupVerified: true, findingsOpen: 1, riskLevel: 'HIGH' },
      { id: 'DB-02', instance: 'DIG-PG-PROD-01', engine: 'PostgreSQL 16 HA', damEnabled: true, tdeEncrypted: true, lastAccessReview: '2026-12-04', backupVerified: true, findingsOpen: 0, riskLevel: 'LOW' },
      { id: 'DB-03', instance: 'PAY-DB-PROD-01', engine: 'Oracle 19c + Vault', damEnabled: true, tdeEncrypted: true, lastAccessReview: '2026-11-29', backupVerified: true, findingsOpen: 0, riskLevel: 'LOW' },
      { id: 'DB-04', instance: 'BI-SANDBOX-03', engine: 'PostgreSQL 15', damEnabled: false, tdeEncrypted: false, lastAccessReview: '2026-10-15', backupVerified: false, findingsOpen: 2, riskLevel: 'HIGH' },
    ],
    softwareLicenses: [
      { id: 'LIC-01', vendor: 'Oracle Corporation', software: 'Oracle 19c Enterprise + RAC + TDE', seatsUsed: 16, seatsTotal: 16, annualBudgetUsd: 245000, actualSpendUsd: 245000, renewalDate: '2027-06-30', eolStatus: 'SUPPORTED' },
      { id: 'LIC-02', vendor: 'Fortinet Security', software: 'FortiSIEM + FortiGate + FortiWeb Suite', seatsUsed: 22, seatsTotal: 25, annualBudgetUsd: 168000, actualSpendUsd: 159500, renewalDate: '2027-03-15', eolStatus: 'SUPPORTED' },
      { id: 'LIC-03', vendor: 'Red Hat', software: 'RHEL Datacenter Subscriptions', seatsUsed: 48, seatsTotal: 54, annualBudgetUsd: 92000, actualSpendUsd: 86400, renewalDate: '2027-04-01', eolStatus: 'SUPPORTED' },
      { id: 'LIC-04', vendor: 'Apache ActiveMQ (OSS)', software: 'OpenWire Broker v5.18.x', seatsUsed: 8, seatsTotal: 8, annualBudgetUsd: 18000, actualSpendUsd: 14200, renewalDate: 'N/A', eolStatus: 'EOSL_REVIEW' },
    ],
    infraTelemetry: [
      { id: 'INF-01', node: 'CBS-DB-PROD-01', role: 'Core Banking DB', cpuPct: 62, memPct: 74, storagePct: 68, latencyMs: 4, availabilityPct: 99.99, status: 'NOMINAL' },
      { id: 'INF-02', node: 'API-GW-PROD', role: 'Digital Ingress Cluster', cpuPct: 78, memPct: 81, storagePct: 44, latencyMs: 19, availabilityPct: 99.96, status: 'ELEVATED' },
      { id: 'INF-03', node: 'SWIFT-GW-01', role: 'SWIFT Alliance Gateway', cpuPct: 31, memPct: 52, storagePct: 39, latencyMs: 3, availabilityPct: 99.99, status: 'NOMINAL' },
      { id: 'INF-04', node: 'AMQ-CORE-01', role: 'Integration Broker', cpuPct: 71, memPct: 83, storagePct: 76, latencyMs: 14, availabilityPct: 99.94, status: 'ELEVATED' },
    ],
    pentests: [
      { id: 'PT-2026-04', scope: 'Mobile Banking iOS/Android & Open Banking APIs', tester: 'External CREST Partner', status: 'RETESTING', criticalFindings: 0, highFindings: 2, remediatedCount: 7, totalFindings: 9, targetClose: '2026-12-22' },
      { id: 'PT-2026-03', scope: 'SWIFT Enclave & External Perimeter Firewall', tester: 'Red Team Assurance', status: 'COMPLETED', criticalFindings: 0, highFindings: 0, remediatedCount: 4, totalFindings: 4, targetClose: '2026-11-30' },
      { id: 'PT-2026-05', scope: 'CBS Oracle Database & Privilege Escalation Paths', tester: 'Internal AppSec & Red Team', status: 'IN_PROGRESS', criticalFindings: 1, highFindings: 3, remediatedCount: 2, totalFindings: 6, targetClose: '2027-01-14' },
    ],
    configBaselines: [
      { id: 'CFG-01', standard: 'CIS RHEL 9 Server Benchmark L2', systemsCount: 38, compliancePct: 94, driftedAssets: 2, status: 'PASSING' },
      { id: 'CFG-02', standard: 'CIS Oracle 19c Database Hardening', systemsCount: 6, compliancePct: 86, driftedAssets: 1, status: 'DRIFT_DETECTED' },
      { id: 'CFG-03', standard: 'FortiOS 7.4 Perimeter Baseline', systemsCount: 4, compliancePct: 97, driftedAssets: 0, status: 'COMPLIANT' },
      { id: 'CFG-04', standard: 'Windows Server 2022 PAM Vault Baseline', systemsCount: 5, compliancePct: 92, driftedAssets: 1, status: 'PASSING' },
    ],
    exposureSurface: [
      { id: 'EXP-01', surface: 'External Web & API Gateway (api.mobile.bank.local)', vector: 'HTTPS / TLS 1.3 + FortiWeb WAF', rating: 'A+', openIssues: 1, dmarcDkim: 'N/A', status: 'PROTECTED' },
      { id: 'EXP-02', surface: 'Corporate Email Gateway (mail.bank.local)', vector: 'SPF + DKIM + DMARC p=reject', rating: 'A', openIssues: 0, dmarcDkim: 'ENFORCED (p=reject)', status: 'PROTECTED' },
      { id: 'EXP-03', surface: 'Partner Clearing API (partner-clearing.bank.local)', vector: 'TLS 1.1 Fallback Pending Retirement', rating: 'C', openIssues: 2, dmarcDkim: 'N/A', status: 'REMEDIATING' },
    ],
    pamAccounts: [
      { id: 'PAM-01', accountName: 'oracle_sysdba', system: 'CBS-DB-PROD-01', rotationDays: 1, lastRotated: '4h ago', dualCustody: true, sessionRecorded: true, status: 'VAULTED' },
      { id: 'PAM-02', accountName: 'swift_hsm_officer', system: 'SWIFT-GW-01', rotationDays: 1, lastRotated: '6h ago', dualCustody: true, sessionRecorded: true, status: 'VAULTED' },
      { id: 'PAM-03', accountName: 'fortigate_super', system: 'FGT-DMZ-01', rotationDays: 7, lastRotated: '2d ago', dualCustody: true, sessionRecorded: true, status: 'VAULTED' },
      { id: 'PAM-04', accountName: 'cbs_eod_batch_svc', system: 'CBS-BATCH-01', rotationDays: 90, lastRotated: '41d ago', dualCustody: false, sessionRecorded: false, status: 'ROTATION_UPGRADE_PENDING' },
    ],
    sodConflicts: [
      { id: 'SOD-01', conflictPair: 'Change Requester  <->  CAB / Security / Technical Approver', rule: 'Maker cannot approve, test-verify, or CAB-vote on self-submitted RFC', enforcement: 'SERVER_ENFORCED_403', blockedAttempts: 0 },
      { id: 'SOD-02', conflictPair: 'System Administrator  <->  Business / CAB Change Approver', rule: 'OS/DB system administrators cannot sign off business or CAB approvals', enforcement: 'SERVER_ENFORCED_403', blockedAttempts: 0 },
      { id: 'SOD-03', conflictPair: 'Internal Auditor  <->  Operational Record Mutator', rule: 'Auditors hold strict read-only permissions across all modules', enforcement: 'SERVER_ENFORCED_403', blockedAttempts: 0 },
      { id: 'SOD-04', conflictPair: 'CAB Member  <->  Duplicate Same-RFC Voter', rule: '2-voter CAB quorum requires two distinct authenticated CAB identities', enforcement: 'SERVER_ENFORCED_409', blockedAttempts: 0 },
    ],
    accessCertifications: [
      { id: 'CERT-01', campaign: 'Q4 Core Banking Privileged Entitlements', totalAccounts: 68, reviewed: 68, revoked: 4, status: 'COMPLETED', dueDate: '2026-12-15' },
      { id: 'CERT-02', campaign: 'Q4 SWIFT Alliance & Payment Switch Access', totalAccounts: 32, reviewed: 28, revoked: 1, status: 'IN_PROGRESS', dueDate: '2026-12-20' },
      { id: 'CERT-03', campaign: 'Q4 Built-in RBAC Governance & Admin Roles', totalAccounts: 24, reviewed: 20, revoked: 0, status: 'IN_PROGRESS', dueDate: '2026-12-24' },
    ],
    bcpPlans: [
      { id: 'BCP-01', plan: 'Core Banking & Ledger Continuity Plan', criticalProcess: 'Customer Deposits, Loans & EOD Settlement', owner: 'Head of Core Banking', recoverySite: 'Tier-3 Secondary DC (Active-Passive)', lastReviewed: '2026-11-18', status: 'ACTIVE' },
      { id: 'BCP-02', plan: 'SWIFT & EthSwitch National Clearing Continuity', criticalProcess: 'RTGS & Cross-Border Settlement', owner: 'Treasury Operations', recoverySite: 'DR HSM Enclave', lastReviewed: '2026-11-24', status: 'ACTIVE' },
      { id: 'BCP-03', plan: 'Digital Channels (Mobile / Web / USSD) Continuity', criticalProcess: '24/7 Retail Payments & Transfers', owner: 'Digital Channels', recoverySite: 'Multi-Zone Kubernetes Cluster', lastReviewed: '2026-12-01', status: 'ACTIVE' },
    ],
    drRunbooks: [
      { id: 'DR-01', system: 'Core Banking Oracle RAC', targetRtoMin: 30, actualRtoMin: 26, targetRpoMin: 15, actualRpoMin: 11, replicationLagSec: 4, status: 'READY' },
      { id: 'DR-02', system: 'Mobile Banking & API Gateway', targetRtoMin: 15, actualRtoMin: 8, targetRpoMin: 5, actualRpoMin: 2, replicationLagSec: 1, status: 'READY' },
      { id: 'DR-03', system: 'SWIFT Alliance Gateway', targetRtoMin: 20, actualRtoMin: 18, targetRpoMin: 5, actualRpoMin: 4, replicationLagSec: 2, status: 'READY' },
      { id: 'DR-04', system: 'BITSCOM Governance Platform', targetRtoMin: 15, actualRtoMin: 6, targetRpoMin: 5, actualRpoMin: 0, replicationLagSec: 0, status: 'READY' },
    ],
    biaRecords: [
      { id: 'BIA-01', process: 'Core Banking Settlement & GL', tier: 'TIER-0', mtdHours: 2, targetRtoMin: 30, targetRpoMin: 15, hourlyImpactUsd: 145000, dependencies: ['CBS-DB-PROD-01', 'SAN-COREDB-01'] },
      { id: 'BIA-02', process: 'Retail Mobile Banking & Wallet Transfers', tier: 'TIER-0', mtdHours: 4, targetRtoMin: 15, targetRpoMin: 5, hourlyImpactUsd: 82000, dependencies: ['API-GW-PROD', 'IAM-IDP-01', 'CBS-DB-PROD-01'] },
      { id: 'BIA-03', process: 'SWIFT Cross-Border Clearing', tier: 'TIER-0', mtdHours: 2, targetRtoMin: 20, targetRpoMin: 5, hourlyImpactUsd: 210000, dependencies: ['SWIFT-GW-01', 'FGT-DMZ-01'] },
      { id: 'BIA-04', process: 'USSD & ATM Card Switching', tier: 'TIER-0', mtdHours: 4, targetRtoMin: 20, targetRpoMin: 5, hourlyImpactUsd: 64000, dependencies: ['ATM-SW-PROD-01', 'AMQ-CORE-01'] },
    ],
    resilienceTests: [
      { id: 'DRT-2026-04', title: 'Core Banking Active-Passive DR Switchover Drill', type: 'LIVE_FAILOVER', date: '2026-12-14', rtoAchieved: '26m (Target 30m)', result: 'PASSED', owner: 'Enterprise Resilience' },
      { id: 'DRT-2026-05', title: 'SWIFT HSM & Clearing Backup Recovery Exercise', type: 'TABLETOP_AND_RESTORE', date: '2026-12-21', rtoAchieved: 'Scheduled', result: 'SCHEDULED', owner: 'Payment Security' },
      { id: 'DRT-2026-03', title: 'Immutable Backup Ransomware Air-Gap Restore Test', type: 'BACKUP_RESTORE', date: '2026-11-28', rtoAchieved: '14m SHA-256 Verified', result: 'PASSED', owner: 'Backup & Storage Ops' },
    ],
    appInventory: [
      { id: 'APP-01', name: 'Mobile Banking App & APIs', criticality: 'TIER-0', owner: 'Digital Channels', sastTool: 'Semgrep / SonarQube', dastTool: 'FortiWeb DAST', openFindings: 2, releaseGate: 'PASSED' },
      { id: 'APP-02', name: 'Internet Banking Portal', criticality: 'TIER-0', owner: 'Digital Channels', sastTool: 'SonarQube', dastTool: 'OWASP ZAP / FortiWeb', openFindings: 1, releaseGate: 'PASSED' },
      { id: 'APP-03', name: 'Merchant Wallet & QR Switch', criticality: 'TIER-1', owner: 'Payments Engineering', sastTool: 'Semgrep', dastTool: 'OWASP ZAP', openFindings: 3, releaseGate: 'REVIEW_REQUIRED' },
      { id: 'APP-04', name: 'Core Banking Interface Bus', criticality: 'TIER-0', owner: 'Middleware Ops', sastTool: 'Trivy / Dependency-Check', dastTool: 'Internal API Scanner', openFindings: 2, releaseGate: 'BLOCKED_BY_CVE' },
    ],
    codeSecurityFindings: [
      { id: 'SEC-CODE-01', app: 'Core Banking Interface Bus', scanner: 'SCA / Dependency', severity: 'CRITICAL', title: 'ActiveMQ OpenWire transitive dependency CVE-2026-18842', status: 'OPEN', remediationSlaDays: -2 },
      { id: 'SEC-CODE-02', app: 'Merchant Wallet & QR Switch', scanner: 'SAST', severity: 'HIGH', title: 'Missing idempotency nonce check on merchant refund handler', status: 'IN_PROGRESS', remediationSlaDays: 5 },
      { id: 'SEC-CODE-03', app: 'Mobile Banking App & APIs', scanner: 'DAST', severity: 'MEDIUM', title: 'Verbose error stack field suppressed in production schema', status: 'FIXED', remediationSlaDays: 0 },
    ],
    apiInventory: [
      { id: 'API-01', endpoint: 'POST /api/v2/payments/instant-transfer', service: 'Digital Banking', auth: 'mTLS + OAuth2 JWT', rateLimit: '1,200 rpm', wafPolicy: 'FortiWeb Strict', piiMasked: true, status: 'COMPLIANT' },
      { id: 'API-02', endpoint: 'POST /api/v1/swift/iso20022/outbound', service: 'Payment Gateway', auth: 'HSM Signed + mTLS', rateLimit: '300 rpm', wafPolicy: 'SWIFT Enclave', piiMasked: true, status: 'COMPLIANT' },
      { id: 'API-03', endpoint: 'GET /api/v1/partner/clearing/status', service: 'Third-party Integration', auth: 'TLS 1.1 Legacy (Retiring)', rateLimit: '150 rpm', wafPolicy: 'IP Allowlist + WAF', piiMasked: true, status: 'REMEDIATING' },
    ],
    vendors: [
      { id: 'VND-01', name: 'Temenos / CBS Core Vendor', category: 'Core Banking Software', riskRating: 'HIGH', dueDiligence: 'PASSED (ISO 27001 + SOC 2)', slaTargetPct: 99.95, actualSlaPct: 99.98, contractValueUsd: 420000, renewalDate: '2027-08-31', connectivity: 'IPsec VPN + Dedicated Support Jump', status: 'ACTIVE' },
      { id: 'VND-02', name: 'Regional Card & ATM Processor', category: 'Payment Switch', riskRating: 'CRITICAL', dueDiligence: 'BRIDGE_LETTER_DUE', slaTargetPct: 99.99, actualSlaPct: 99.94, contractValueUsd: 310000, renewalDate: '2027-01-31', connectivity: 'mTLS + Dedicated MPLS', status: 'REVIEW_DUE' },
      { id: 'VND-03', name: 'National Telco USSD Gateway', category: 'Telecom & USSD', riskRating: 'MEDIUM', dueDiligence: 'PASSED', slaTargetPct: 99.90, actualSlaPct: 99.92, contractValueUsd: 125000, renewalDate: '2027-05-15', connectivity: 'Site-to-Site IPsec', status: 'ACTIVE' },
      { id: 'VND-04', name: 'SWIFT Alliance Clearing Partner', category: 'Messaging Network', riskRating: 'HIGH', dueDiligence: 'PASSED (SWIFT CSP)', slaTargetPct: 99.99, actualSlaPct: 99.99, contractValueUsd: 195000, renewalDate: '2027-11-30', connectivity: 'HSM Hardware + mTLS', status: 'ACTIVE' },
    ],
    vendorRiskAuditLog,
    vendorSlaMonitors: [
      {
        vendorId: 'VND-01',
        vendorName: 'Temenos / CBS Core Vendor',
        tier: 'TIER-0',
        responseTimeMs: 142,
        responseThresholdMs: 250,
        uptimePct: 99.98,
        targetSlaPct: 99.95,
        breachStatus: 'COMPLIANT',
        breachCount: 0,
        lastCheckedAt: isoOffset(0, 0),
        lastDispatchedAt: null,
        dispatchChannels: ['Notification Center', 'SMTP Email Relay', 'FortiSIEM'],
      },
      {
        vendorId: 'VND-02',
        vendorName: 'Regional Card & ATM Processor',
        tier: 'TIER-0',
        responseTimeMs: 318,
        responseThresholdMs: 220,
        uptimePct: 99.94,
        targetSlaPct: 99.99,
        breachStatus: 'BREACHED',
        breachCount: 1,
        lastCheckedAt: isoOffset(0, 0),
        lastDispatchedAt: isoOffset(0, -1),
        dispatchChannels: ['Notification Center', 'SMTP Email Relay', 'Cortex SOAR'],
      },
      {
        vendorId: 'VND-03',
        vendorName: 'National Telco USSD Gateway',
        tier: 'TIER-1',
        responseTimeMs: 394,
        responseThresholdMs: 300,
        uptimePct: 98.2,
        targetSlaPct: 99.9,
        breachStatus: 'BREACHED',
        breachCount: 2,
        lastCheckedAt: isoOffset(0, 0),
        lastDispatchedAt: isoOffset(0, 0),
        dispatchChannels: ['Notification Center', 'SMTP Email Relay', 'FortiSIEM'],
      },
      {
        vendorId: 'VND-04',
        vendorName: 'SWIFT Alliance Clearing Partner',
        tier: 'TIER-0',
        responseTimeMs: 88,
        responseThresholdMs: 180,
        uptimePct: 99.99,
        targetSlaPct: 99.99,
        breachStatus: 'COMPLIANT',
        breachCount: 0,
        lastCheckedAt: isoOffset(0, 0),
        lastDispatchedAt: null,
        dispatchChannels: ['Notification Center', 'SWIFT Security Ops'],
      },
    ],
    vendorSlaDispatches: [
      {
        id: 'DSP-0002',
        vendorId: 'VND-03',
        vendorName: 'National Telco USSD Gateway',
        severity: 'CRITICAL',
        responseTimeMs: 394,
        responseThresholdMs: 300,
        uptimePct: 98.2,
        triggerMode: 'AUTO_THRESHOLD_BREACH',
        channels: ['Notification Center', 'SMTP Email Relay', 'FortiSIEM'],
        actor: 'sla-monitor@bitscom.local',
        dispatchedAt: isoOffset(0, 0),
        deliveryStatus: 'DISPATCHED',
        reason: 'Response latency 394ms exceeded 300ms threshold (+94ms)',
      },
      {
        id: 'DSP-0001',
        vendorId: 'VND-02',
        vendorName: 'Regional Card & ATM Processor',
        severity: 'CRITICAL',
        responseTimeMs: 318,
        responseThresholdMs: 220,
        uptimePct: 99.94,
        triggerMode: 'AUTO_THRESHOLD_BREACH',
        channels: ['Notification Center', 'SMTP Email Relay', 'Cortex SOAR'],
        actor: 'sla-monitor@bitscom.local',
        dispatchedAt: isoOffset(0, -1),
        deliveryStatus: 'DISPATCHED',
        reason: 'Response latency 318ms exceeded 220ms threshold (+98ms)',
      },
    ],
    knowledgeArticles: [
      { id: 'KB-001', type: 'SOP', title: 'SOP-01: Major Security Incident War Room & Regulatory Escalation', category: 'Cybersecurity Operations', author: 'IS Security Director', updatedAt: isoOffset(-3), views: 148, summary: 'Mandatory 15-minute triage escalation, SIEM evidence preservation, NBE/INSA 24h notification gates, and War Room bridge roles.' },
      { id: 'KB-002', type: 'SOP', title: 'SOP-02: Core Banking Oracle Data Guard Planned Switchover & Rollback', category: 'Database Operations', author: 'DBA Lead', updatedAt: isoOffset(-5), views: 112, summary: 'Pre-change ZFS snapshot check, Data Guard apply lag verification, datapatch sequence, and instant revert playbook.' },
      { id: 'KB-003', type: 'KB', title: 'KEDB-01: Envoy Upstream Pool Exhaustion Mitigations (PRB-2026-0012)', category: 'IT Service Management', author: 'Platform SRE', updatedAt: isoOffset(-2), views: 94, summary: 'Known workaround: set K8s HPA floor to 24 pods 2 hours prior to salary-day peak and tune idle timeout to 45s.' },
      { id: 'KB-004', type: 'SOP', title: 'SOP-03: Cryptographic Evidence Chain-of-Custody & SHA-256 Vault Procedure', category: 'Governance & Audit', author: 'Internal Audit Lead', updatedAt: isoOffset(-1), views: 132, summary: 'Steps to upload read-only immutable compliance artifacts outside web root and verify SHA-256 checksums for external regulators.' },
      { id: 'KB-005', type: 'KB', title: 'KB-02: FortiGate & FortiWeb Emergency IP/IOC Containment Checklist', category: 'Network Security', author: 'SOC Tier 2', updatedAt: isoOffset(-4), views: 87, summary: 'Apply threat intel block group on FGT-DMZ-01, validate WAF virtual patch signature, and link change ticket.' },
    ],
    systemSettings: {
      organizationName: 'Bank Enterprise — Technology, Risk & Security Division',
      slaCriticalMinutes: 60,
      slaHighMinutes: 120,
      enforceMfaAllRoles: true,
      blackoutStrictMode: true,
      aiHumanApprovalRequired: true,
      auditRetentionDays: 2555,
      siemForwardingActive: true,
    },
  };
}

export function registerEnterprisePlatformRoutes({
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
  getPlatformData,
  setPlatformData,
  persistState,
  createRecordHelper,
}) {
  const getP = () => getPlatformData();

  function computeExecutiveKpis() {
    const p = getP();
    const activeRisks = records.filter((r) => r.type === 'RISK' && !CLOSED.has(r.status));
    const avgRiskScore = activeRisks.length
      ? Math.round(
          (activeRisks.reduce((sum, r) => sum + (r.likelihood || 3) * (r.impact || 4), 0) /
            activeRisks.length) *
            4
        )
      : 42;
    const openIncidents = records.filter((r) => r.type === 'INCIDENT' && !CLOSED.has(r.status));
    const mttrList = records.filter((r) => r.type === 'INCIDENT' && Number.isFinite(r.mttrMinutes));
    const incidentMttrMinutes = mttrList.length
      ? Math.round(mttrList.reduce((s, x) => s + x.mttrMinutes, 0) / mttrList.length)
      : 32;
    const slaMetCount = records.filter(
      (r) => r.type === 'INCIDENT' && (r.mttrMinutes ?? 35) <= (r.slaTargetMinutes ?? 120)
    ).length;
    const slaCompliancePct = mttrList.length ? Math.round((slaMetCount / mttrList.length) * 100) : 96;
    const patchRecs = records.filter((r) => r.type === 'PATCH');
    const patchCompliancePct = patchRecs.length
      ? Math.round(
          patchRecs.reduce((s, x) => s + (x.compliancePct ?? (CLOSED.has(x.status) ? 100 : 55)), 0) /
            patchRecs.length
        )
      : 84;
    const failedChg = changes.filter((c) => c.status === 'FAILED' || c.status === 'ROLLED_BACK').length;
    const doneChg = changes.filter((c) => c.status === 'COMPLETED').length;
    const changeFailurePct =
      failedChg + doneChg > 0 ? Math.round((failedChg / (failedChg + doneChg)) * 100) : 8;
    const openCriticalVulns = vulnerabilities.filter(
      (v) => v.status !== 'VERIFIED_CLOSED' && v.severity === 'CRITICAL'
    ).length;
    const closedFindings = auditFindings.filter((f) => f.status === 'VERIFIED').length;
    const auditClosurePct = auditFindings.length
      ? Math.round((closedFindings / auditFindings.length) * 100)
      : 75;
    const readyDr = p.drRunbooks.filter((d) => d.status === 'READY').length;
    const drReadinessPct = p.drRunbooks.length
      ? Math.round((readyDr / p.drRunbooks.length) * 100)
      : 100;
    const controlEffectivenessPct = p.controlLibrary.length
      ? Math.round(
          p.controlLibrary.reduce((s, c) => s + c.effectivenessPct, 0) / p.controlLibrary.length
        )
      : 91;
    const criticalServiceAvailability = p.businessServices.length
      ? Number(
          (
            p.businessServices.reduce((s, b) => s + b.availabilityPct, 0) /
            p.businessServices.length
          ).toFixed(2)
        )
      : 99.97;

    const totalBudget = p.softwareLicenses.reduce((s, l) => s + l.annualBudgetUsd, 0);
    const totalSpend = p.softwareLicenses.reduce((s, l) => s + l.actualSpendUsd, 0);

    return {
      overallRiskExposure: avgRiskScore,
      criticalServiceAvailability,
      openCriticalVulns,
      incidentMttrMinutes,
      changeFailurePct,
      slaCompliancePct,
      patchCompliancePct,
      auditClosurePct,
      drReadinessPct,
      controlEffectivenessPct,
      activeIncidentsCount: openIncidents.length,
      totalBudgetUsd: totalBudget,
      totalSpendUsd: totalSpend,
    };
  }

  function buildDeterministicAiInsights() {
    const p = getP();
    const kpis = computeExecutiveKpis();
    const overdueVulns = vulnerabilities.filter(
      (v) => v.status !== 'VERIFIED_CLOSED' && v.slaDaysRemaining <= 3
    );
    const activeRisks = records.filter((r) => r.type === 'RISK' && !CLOSED.has(r.status));
    const aboveAppetite = p.rcsaAssessments.filter((r) => r.residualScore > r.appetiteThreshold);
    const expiringCerts = certificateRecords.filter((c) => c.expiresInDays <= 21);
    const overdueRisks = activeRisks.filter(
      (r) => r.dueDate && new Date(r.dueDate).getTime() < Date.now()
    );

    const vulnQueue = vulnerabilities
      .filter((v) => v.status !== 'VERIFIED_CLOSED')
      .map((v) => {
        const asset = cmdbAssets.find((a) => a.name === v.asset);
        const tierBoost = asset?.criticality === 'TIER-0' ? 2.2 : 1.3;
        const internetBoost = v.internetExposed ? 1.8 : 0;
        const slaUrgency = v.slaDaysRemaining < 0 ? 3.0 : v.slaDaysRemaining <= 3 ? 1.5 : 0;
        const compositeScore = Number((v.cvss + tierBoost + internetBoost + slaUrgency).toFixed(1));
        return {
          id: v.id,
          cve: v.cve,
          asset: v.asset,
          service: v.service,
          compositeScore,
          recommendedAction:
            v.slaDaysRemaining < 0
              ? 'Escalate emergency patch RFC & isolate management interface via PAM jump host'
              : 'Prioritize in next maintenance window with backup & rollback verification',
          targetView: 'VULNERABILITIES',
        };
      })
      .sort((a, b) => b.compositeScore - a.compositeScore);

    const analysts = [
      {
        capability: 'AI Executive Intelligence',
        domain: 'Executive Command',
        summary: `Critical service availability stands at ${kpis.criticalServiceAvailability}% while overall IT risk exposure is ${kpis.overallRiskExposure}/100. Closing ${overdueVulns.length} urgent CVE(s) and ${overdueRisks.length} overdue risk treatment(s) reduces residual exposure by an estimated 24%.`,
        recommendation: 'Authorize emergency maintenance review for ActiveMQ OpenWire and partner TLS 1.3 cutover.',
        humanAuthRequired: true,
        authorizedRole: 'Executive / IS Security Director',
        targetView: 'EXECUTIVE',
      },
      {
        capability: 'AI Risk Analyst',
        domain: 'Enterprise Risk & RCSA',
        summary: `${aboveAppetite.length} RCSA domain(s) currently exceed risk appetite threshold (${aboveAppetite.map((r) => r.domain).join(', ')}).`,
        recommendation: 'Maintain human-signed mitigation milestones rather than extending temporary risk exceptions.',
        humanAuthRequired: true,
        authorizedRole: 'Risk Owner / IS Security Manager',
        targetView: 'RISK',
      },
      {
        capability: 'AI SOC Analyst',
        domain: 'Cybersecurity Operations',
        summary: `SIEM correlation clusters impossible-travel PAM anomaly (ALT-9041) and DB enumeration (ALT-9038) on Tier-0 identity/database planes.`,
        recommendation: 'Review containment logs on DFIR-2026-07 and confirm zero lateral credential reuse before closing bridge.',
        humanAuthRequired: true,
        authorizedRole: 'IS Security Officer / Incident Responder',
        targetView: 'SECURITY_OPS',
      },
      {
        capability: 'AI Incident Assistant',
        domain: 'IT Service Management',
        summary: `Historical incident correlation matches INC-2026-00087 directly to Known Error PRB-2026-0012 (Envoy keepalive saturation).`,
        recommendation: 'Apply HPA replica floor of 24 pods ahead of salary-day peak and close MI-2026-004 PIR review.',
        humanAuthRequired: true,
        authorizedRole: 'Incident Responder / Change Manager',
        targetView: 'MAJOR_INCIDENTS',
      },
      {
        capability: 'AI Audit Assistant',
        domain: 'Audit & Evidence',
        summary: `${auditFindings.filter((f) => f.status !== 'VERIFIED').length} audit findings remain open or in progress; SHA-256 evidence artifacts cover AUD-2026-019 and AUD-2026-022.`,
        recommendation: 'Attach mTLS post-change verification evidence to AUD-2026-022 prior to Internal Auditor sign-off.',
        humanAuthRequired: true,
        authorizedRole: 'Internal Auditor',
        targetView: 'AUDIT',
      },
      {
        capability: 'AI Compliance Analyst',
        domain: 'Regulatory Compliance',
        summary: `Cross-framework control CTRL-CRP-03 impacts 5 frameworks (SWIFT CSP, PCI-DSS, INSA, NIST CSF, GDPR). Remediating TLS 1.1 upgrades all 5 scores simultaneously.`,
        recommendation: 'Execute automated test on CTRL-CRP-03 once CHG-2026-B4E7F912 closes.',
        humanAuthRequired: true,
        authorizedRole: 'IS Security Manager',
        targetView: 'COMPLIANCE',
      },
      {
        capability: 'AI Vulnerability Prioritization',
        domain: 'Vulnerability & Patch',
        summary: vulnQueue.length
          ? `Top exposure: ${vulnQueue[0].cve} on ${vulnQueue[0].asset} (composite score ${vulnQueue[0].compositeScore}).`
          : 'All tracked CVEs are closed.',
        recommendation: vulnQueue[0]?.recommendedAction || 'Maintain weekly scanning cadence.',
        humanAuthRequired: true,
        authorizedRole: 'Patch Administrator / CAB',
        targetView: 'VULNERABILITIES',
      },
      {
        capability: 'AI Change Risk Analyst',
        domain: 'Change Management',
        summary: `Pending Core Banking and SWIFT RFCs avoid EOD Settlement blackout (22:00-00:30 UTC), with pre-change backups verified.`,
        recommendation: 'Enforce 2-voter CAB quorum and verify standby Data Guard sync prior to execution.',
        humanAuthRequired: true,
        authorizedRole: 'CAB Member / Change Manager',
        targetView: 'CHANGE',
      },
      {
        capability: 'AI Knowledge Assistant',
        domain: 'Knowledge & SOPs',
        summary: `${p.knowledgeArticles.length} verified SOP and KEDB articles indexed across SOC, DBA, Change, and Evidence procedures.`,
        recommendation: 'Surface SOP-02 and KEDB-01 directly to implementers on Core Banking and API Gateway tickets.',
        humanAuthRequired: false,
        authorizedRole: 'All Authenticated Staff',
        targetView: 'PROBLEMS',
      },
      {
        capability: 'Predictive Analytics',
        domain: 'SLA & Certificate Watch',
        summary: `${expiringCerts.length} certificate(s) expire within 21 days and SLA breach forecast flags AMQ-CORE-01 queue depth alert (EVT-2026-882).`,
        recommendation: 'Promote EVT-2026-882 if dead-letter queue exceeds 500 messages and approve PKI renewal tickets.',
        humanAuthRequired: true,
        authorizedRole: 'IT Operations / Security Officer',
        targetView: 'CONFIG_COMPLIANCE',
      },
    ];

    return {
      generatedAt: new Date().toISOString(),
      modelMode: process.env.GEMINI_API_KEY ? 'Live Gemini + Quantitative Engine' : 'Quantitative Governance Engine',
      kpis,
      analysts,
      prioritizedVulnerabilities: vulnQueue.slice(0, 5),
      slaForecast: {
        atRiskCount: overdueVulns.length + overdueRisks.length + expiringCerts.length,
        expiringCerts: expiringCerts.map((c) => `${c.commonName} (${c.expiresInDays}d)`),
      },
    };
  }

  app.get('/api/v1/platform/state', (_req, res) => {
    const p = getP();
    res.json({
      ...p,
      executiveKpis: computeExecutiveKpis(),
      aiInsights: buildDeterministicAiInsights(),
      workersStatus: workers.getStatus(),
    });
  });

  app.get('/api/v1/ai/insights', (_req, res) => {
    res.json(buildDeterministicAiInsights());
  });

  app.post('/api/v1/ai/analyze', async (req, res) => {
    const domain = String(req.body?.domain || 'Executive Intelligence').trim();
    const question = String(req.body?.question || '').trim();
    if (!question) {
      return res.status(400).json({ error: 'Analysis prompt is required.' });
    }
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings -> Secrets to run generative synthesis.',
        deterministicInsights: buildDeterministicAiInsights(),
      });
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
      const insights = buildDeterministicAiInsights();
      const contextPayload = {
        domain,
        kpis: insights.kpis,
        topVulnerabilities: insights.prioritizedVulnerabilities,
        openFindings: auditFindings.filter((f) => f.status !== 'VERIFIED').map((f) => ({ id: f.id, title: f.title, status: f.status })),
        pendingChanges: changes.filter((c) => c.status === 'PENDING_APPROVAL').map((c) => ({ key: c.changeKey, title: c.title, priority: c.priority })),
      };
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Domain focus: ${domain}\nLive BITSCOM metrics context: ${JSON.stringify(contextPayload)}\nOperator question: ${question}`,
        config: {
          systemInstruction:
            'You are the BITSCOM Banking Enterprise AI Advisor. Provide concise, factual, audit-safe recommendations grounded strictly in the provided JSON context. Clearly state which actions require human authorization (CAB approval, risk acceptance, or regulatory sign-off). Keep output under 180 words.',
        },
      });
      auditLedger.append({
        actor: req.authUser?.email || 'system',
        actorRole: req.authUser?.role || 'USER',
        action: 'AI_DOMAIN_ANALYSIS',
        resourceType: 'AI_INTELLIGENCE',
        resourceId: domain,
        outcome: 'SUCCESS',
        details: `Generated AI advisory brief for ${domain}`,
      });
      return res.json({
        domain,
        analysis: response.text || 'No narrative returned.',
        humanAuthorizationNotice: 'Advisory only — privileged actions, risk acceptance, and CAB/regulatory approvals require human authorization.',
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      return res.status(502).json({
        error: err?.message || 'Unable to complete Gemini analysis.',
      });
    }
  });

  // ITSM: Submit Service Catalog Request -> creates live Service Request + Work Order + Ticket record
  app.post('/api/v1/platform/service-requests', (req, res) => {
    const p = getP();
    const catalogId = String(req.body?.catalogId || 'CAT-01');
    const cat = p.serviceCatalog.find((c) => c.id === catalogId) || p.serviceCatalog[0];
    const title = String(req.body?.title || cat.name).trim();
    const priority = String(req.body?.priority || 'MEDIUM').toUpperCase();
    const businessService = String(req.body?.businessService || cat.category).trim();
    const id = `REQ-${new Date().getUTCFullYear()}-${String(415 + p.serviceRequests.length).padStart(4, '0')}`;
    const woKey = `WO-${new Date().getUTCFullYear()}-${120 + p.serviceRequests.length}`;
    const reqItem = {
      id,
      catalogId: cat.id,
      title,
      requester: req.authUser.email,
      businessService,
      priority,
      status: cat.approvalRequired ? 'PENDING_APPROVAL' : 'IN_PROGRESS',
      workOrderKey: woKey,
      assignedTeam: cat.ownerTeam,
      slaDue: isoOffset(0, cat.slaHours),
      createdAt: new Date().toISOString(),
    };
    p.serviceRequests.unshift(reqItem);
    createRecordHelper({
      type: 'TICKET',
      title: `[${id}] ${title}`,
      description: `Catalog request ${cat.id} (${cat.name}) assigned to ${cat.ownerTeam}. Work order: ${woKey}.`,
      priority,
      service: businessService,
      owner: cat.ownerTeam,
      requester: req.authUser.email,
      category: cat.category,
    });
    auditLedger.append({
      actor: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'SERVICE_REQUEST_CREATED',
      resourceType: 'ITSM',
      resourceId: id,
      outcome: 'SUCCESS',
      details: `${title} (${woKey})`,
    });
    persistState();
    res.status(201).json(reqItem);
  });

  app.post('/api/v1/platform/service-requests/:id/advance', (req, res) => {
    const p = getP();
    const item = p.serviceRequests.find((r) => r.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Service request not found' });
    item.status =
      item.status === 'PENDING_APPROVAL'
        ? 'IN_PROGRESS'
        : item.status === 'IN_PROGRESS'
        ? 'FULFILLED'
        : 'FULFILLED';
    auditLedger.append({
      actor: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'SERVICE_REQUEST_UPDATED',
      resourceType: 'ITSM',
      resourceId: item.id,
      outcome: 'SUCCESS',
      details: `Status -> ${item.status}`,
    });
    persistState();
    res.json(item);
  });

  // ITSM: Promote Event to Live Incident
  app.post('/api/v1/platform/events/:id/promote', (req, res) => {
    const p = getP();
    const ev = p.events.find((e) => e.id === req.params.id);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (ev.linkedIncident) return res.json(ev);
    const createdInc = createRecordHelper({
      type: 'INCIDENT',
      title: `Event escalation: ${ev.metric} on ${ev.asset}`,
      description: `Automatically promoted from ${ev.source} event ${ev.id}.`,
      priority: ev.severity,
      service: ev.service,
      affectedAsset: ev.asset,
      owner: 'NOC / SRE Tier 2',
      requester: req.authUser.email,
    });
    ev.status = 'PROMOTED_TO_INCIDENT';
    ev.linkedIncident = createdInc.recordKey;
    auditLedger.append({
      actor: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'EVENT_PROMOTED_TO_INCIDENT',
      resourceType: 'ITSM',
      resourceId: ev.id,
      outcome: 'SUCCESS',
      details: `Created ${createdInc.recordKey}`,
    });
    persistState();
    res.json({ event: ev, incident: createdInc });
  });

  // ITSM: Major Incident War Room Log & PIR Closure
  app.post('/api/v1/platform/major-incidents/:id/war-room', (req, res) => {
    const p = getP();
    const mi = p.majorIncidents.find((m) => m.id === req.params.id);
    if (!mi) return res.status(404).json({ error: 'Major incident not found' });
    const note = String(req.body?.note || '').trim();
    const closePir = Boolean(req.body?.completePir);
    if (note) {
      mi.warRoomLog.unshift({
        id: `WR-${Date.now()}`,
        author: req.authUser.email,
        note,
        timestamp: new Date().toISOString(),
      });
    }
    if (closePir) {
      mi.status = 'RESOLVED';
      mi.pirStatus = 'COMPLETED';
      if (req.body?.rootCause) mi.rootCause = String(req.body.rootCause);
      if (req.body?.lessonsLearned) mi.lessonsLearned = String(req.body.lessonsLearned);
    }
    persistState();
    res.json(mi);
  });

  // ITSM / DevSecOps: Advance Release
  app.post('/api/v1/platform/releases/:id/advance', (req, res) => {
    const p = getP();
    const rel = p.releases.find((r) => r.id === req.params.id);
    if (!rel) return res.status(404).json({ error: 'Release not found' });
    if (rel.status === 'IN_TESTING') {
      rel.securityGate = 'PASSED';
      rel.status = 'CAB_PENDING';
    } else if (rel.status === 'CAB_PENDING') {
      rel.status = 'READY_FOR_DEPLOY';
    } else if (rel.status === 'READY_FOR_DEPLOY') {
      rel.status = 'DEPLOYED';
    }
    persistState();
    res.json(rel);
  });

  // GRC: Test Reusable Cross-Framework Control
  app.post('/api/v1/platform/controls/:id/test', (req, res) => {
    const p = getP();
    const ctrl = p.controlLibrary.find((c) => c.id === req.params.id);
    if (!ctrl) return res.status(404).json({ error: 'Control not found' });
    ctrl.lastResult = 'PASS';
    ctrl.effectivenessPct = Math.min(100, Math.max(ctrl.effectivenessPct, 96));
    ctrl.lastTestedAt = new Date().toISOString();
    auditLedger.append({
      actor: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'CONTROL_TEST_EXECUTED',
      resourceType: 'COMPLIANCE',
      resourceId: ctrl.id,
      outcome: 'PASS',
      details: `Tested across ${ctrl.frameworks.length} regulatory frameworks`,
    });
    persistState();
    res.json(ctrl);
  });

  // GRC: Policy Lifecycle & Create
  app.post('/api/v1/platform/policies', (req, res) => {
    const p = getP();
    const title = String(req.body?.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Policy title is required.' });
    const policy = {
      id: `POL-${String(10 + p.policies.length).padStart(2, '0')}`,
      title,
      owner: String(req.body?.owner || req.authUser.displayName).trim(),
      version: 'v1.0',
      frameworks: Array.isArray(req.body?.frameworks) && req.body.frameworks.length ? req.body.frameworks : ['ISO_27001', 'NBE_DIR'],
      status: 'DRAFT',
      attestationPct: 0,
      nextReview: isoOffset(365).slice(0, 10),
    };
    p.policies.unshift(policy);
    persistState();
    res.status(201).json(policy);
  });

  app.post('/api/v1/platform/policies/:id/advance', (req, res) => {
    const p = getP();
    const pol = p.policies.find((x) => x.id === req.params.id);
    if (!pol) return res.status(404).json({ error: 'Policy not found' });
    if (pol.status === 'DRAFT') pol.status = 'IN_REVIEW';
    else if (pol.status === 'IN_REVIEW') {
      pol.status = 'PUBLISHED';
      pol.attestationPct = Math.max(pol.attestationPct, 95);
    }
    persistState();
    res.json(pol);
  });

  // GRC: Calendar item update
  app.post('/api/v1/platform/calendar/:id/complete', (req, res) => {
    const p = getP();
    const item = p.regulatoryCalendar.find((c) => c.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Calendar item not found' });
    item.status = 'COMPLETED';
    persistState();
    res.json(item);
  });

  // CyberOps: Threat Intel & Endpoint Isolation
  app.post('/api/v1/platform/threat-intel/:id/block', (req, res) => {
    const p = getP();
    const ti = p.threatIntel.find((t) => t.id === req.params.id);
    if (!ti) return res.status(404).json({ error: 'Threat indicator not found' });
    ti.actionStatus = 'BLOCKED_ON_WAF_FW';
    auditLedger.append({
      actor: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'IOC_BLOCK_ENFORCED',
      resourceType: 'CYBER_OPS',
      resourceId: ti.id,
      outcome: 'SUCCESS',
      details: `Enforced block for ${ti.indicator}`,
    });
    persistState();
    res.json(ti);
  });

  app.post('/api/v1/platform/endpoints/:id/toggle-isolate', (req, res) => {
    const p = getP();
    const ep = p.endpoints.find((e) => e.id === req.params.id);
    if (!ep) return res.status(404).json({ error: 'Endpoint not found' });
    ep.isolated = !ep.isolated;
    ep.edrStatus = ep.isolated ? 'ISOLATED_VLAN99' : 'HEALTHY';
    persistState();
    res.json(ep);
  });

  // Infra / Config Baseline remediation
  app.post('/api/v1/platform/baselines/:id/remediate', (req, res) => {
    const p = getP();
    const b = p.configBaselines.find((x) => x.id === req.params.id);
    if (!b) return res.status(404).json({ error: 'Baseline not found' });
    b.driftedAssets = 0;
    b.compliancePct = 100;
    b.status = 'COMPLIANT';
    persistState();
    res.json(b);
  });

  // IAM: PAM Rotate & Access Certification advance
  app.post('/api/v1/platform/pam/:id/rotate', (req, res) => {
    const p = getP();
    const acc = p.pamAccounts.find((a) => a.id === req.params.id);
    if (!acc) return res.status(404).json({ error: 'PAM account not found' });
    acc.lastRotated = 'Just now';
    acc.dualCustody = true;
    acc.sessionRecorded = true;
    acc.status = 'VAULTED';
    auditLedger.append({
      actor: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'PAM_SECRET_ROTATED',
      resourceType: 'IAM',
      resourceId: acc.id,
      outcome: 'SUCCESS',
      details: `Rotated ${acc.accountName} on ${acc.system}`,
    });
    persistState();
    res.json(acc);
  });

  app.post('/api/v1/platform/certifications/:id/certify', (req, res) => {
    const p = getP();
    const camp = p.accessCertifications.find((c) => c.id === req.params.id);
    if (!camp) return res.status(404).json({ error: 'Campaign not found' });
    camp.reviewed = camp.totalAccounts;
    camp.status = 'COMPLETED';
    persistState();
    res.json(camp);
  });

  // Business Resilience: Record DR Test / Refresh DR Readiness
  app.post('/api/v1/platform/resilience-tests', (req, res) => {
    const p = getP();
    const title = String(req.body?.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Exercise title required.' });
    const item = {
      id: `DRT-${new Date().getUTCFullYear()}-${String(10 + p.resilienceTests.length).padStart(2, '0')}`,
      title,
      type: String(req.body?.type || 'LIVE_FAILOVER').toUpperCase(),
      date: new Date().toISOString().slice(0, 10),
      rtoAchieved: String(req.body?.rtoAchieved || '22m (Target 30m)'),
      result: 'PASSED',
      owner: req.authUser.displayName,
    };
    p.resilienceTests.unshift(item);
    persistState();
    res.status(201).json(item);
  });

  // DevSecOps: Mark Code Finding Fixed
  app.post('/api/v1/platform/code-findings/:id/fix', (req, res) => {
    const p = getP();
    const f = p.codeSecurityFindings.find((x) => x.id === req.params.id);
    if (!f) return res.status(404).json({ error: 'Code finding not found' });
    f.status = 'FIXED';
    persistState();
    res.json(f);
  });

  // Vendor & Third-Party Risk: Complete Due Diligence Review
  app.post('/api/v1/platform/vendors/:id/review', (req, res) => {
    const p = getP();
    const v = p.vendors.find((x) => x.id === req.params.id);
    if (!v) return res.status(404).json({ error: 'Vendor not found' });
    v.dueDiligence = 'PASSED (Verified)';
    v.status = 'ACTIVE';
    persistState();
    res.json(v);
  });

  // Vendor & Third-Party Risk: Immutable Risk Calculation & Threshold Override Audit Log
  app.post('/api/v1/platform/vendors/risk-audit', (req, res) => {
    const p = getP();
    if (!Array.isArray(p.vendorRiskAuditLog)) p.vendorRiskAuditLog = buildSeedVendorRiskAuditLog();
    const b = req.body || {};
    const eventType = b.eventType === 'THRESHOLD_OVERRIDE' ? 'THRESHOLD_OVERRIDE' : 'RISK_CALCULATION';
    const vendorName = String(b.vendorName || 'Third-Party Vendor').trim();
    const inherentScore = Math.max(0, Math.min(100, Number(b.inherentScore ?? 0)));
    const residualScore = Math.max(0, Math.min(100, Number(b.residualScore ?? 0)));
    const thresholdScore = Math.max(25, Math.min(95, Number(b.thresholdScore ?? 75)));
    const previousThreshold = Math.max(25, Math.min(95, Number(b.previousThreshold ?? thresholdScore)));
    const overrideReason = String(b.overrideReason || '').trim();
    if (eventType === 'THRESHOLD_OVERRIDE' && !overrideReason) {
      return res.status(400).json({ error: 'Override justification reason is required for threshold changes.' });
    }
    const latest = p.vendorRiskAuditLog[0];
    const seq = (latest?.seq || 0) + 1;
    const prevHash = latest?.entryHash || 'GENESIS-VENDOR-RISK-CHAIN';
    const timestamp = new Date().toISOString();
    const actor = req.authUser?.email || 'system@bank.local';
    const entryHash = computeVendorAuditEntryHash({
      seq,
      timestamp,
      eventType,
      actor,
      vendorName,
      inherentScore,
      residualScore,
      thresholdScore,
      overrideReason,
      prevHash,
    });
    const entry = {
      id: `VRA-${String(seq).padStart(4, '0')}`,
      seq,
      timestamp,
      eventType,
      actor,
      actorRole: req.authUser?.role || 'Risk Owner',
      vendorName,
      inherentScore,
      residualScore,
      thresholdScore,
      previousThreshold,
      tier: String(b.tier || (residualScore >= thresholdScore ? 'CRITICAL' : 'HIGH')).toUpperCase(),
      overrideReason: overrideReason || 'Dynamic TPRM scoring calculation executed',
      factorsSummary: String(b.factorsSummary || '').slice(0, 200),
      prevHash,
      entryHash,
    };
    p.vendorRiskAuditLog.unshift(entry);
    if (p.vendorRiskAuditLog.length > 100) {
      p.vendorRiskAuditLog = p.vendorRiskAuditLog.slice(0, 100);
    }
    const ledgerEvent = auditLedger.append({
      actor,
      actorRole: req.authUser?.role || 'Risk Owner',
      action: eventType === 'THRESHOLD_OVERRIDE' ? 'VENDOR_RISK_THRESHOLD_OVERRIDE' : 'VENDOR_RISK_CALCULATION',
      resourceType: 'THIRD_PARTY_RISK',
      resourceId: vendorName,
      outcome: 'SUCCESS',
      details:
        eventType === 'THRESHOLD_OVERRIDE'
          ? `Threshold override ${previousThreshold}->${thresholdScore} for ${vendorName} (${overrideReason})`
          : `Calculated residual risk ${residualScore}/100 (inherent ${inherentScore}, threshold ${thresholdScore}) for ${vendorName}`,
    });
    persistState();
    res.status(201).json({ entry, vendorRiskAuditLog: p.vendorRiskAuditLog, ledgerEvent });
  });

  // Vendor & Third-Party Risk: Real-Time SLA Breach Alert & Notification Dispatch
  app.post('/api/v1/platform/vendors/sla-breach-dispatch', async (req, res) => {
    const p = getP();
    if (!Array.isArray(p.vendorSlaMonitors)) {
      p.vendorSlaMonitors = createInitialPlatformData().vendorSlaMonitors;
    }
    if (!Array.isArray(p.vendorSlaDispatches)) {
      p.vendorSlaDispatches = [];
    }
    const b = req.body || {};
    const vendorId = String(b.vendorId || 'VND-03').trim();
    const monitor = p.vendorSlaMonitors.find((m) => m.vendorId === vendorId);
    const vendorName = String(b.vendorName || monitor?.vendorName || vendorId).trim();
    const responseTimeMs = Math.max(10, Math.round(Number(b.responseTimeMs ?? monitor?.responseTimeMs ?? 350)));
    const responseThresholdMs = Math.max(50, Math.round(Number(b.responseThresholdMs ?? monitor?.responseThresholdMs ?? 250)));
    const uptimePct = Number(b.uptimePct ?? monitor?.uptimePct ?? 99.5);
    const targetSlaPct = Number(b.targetSlaPct ?? monitor?.targetSlaPct ?? 99.9);
    const isBreached = responseTimeMs > responseThresholdMs || uptimePct < targetSlaPct;
    const channels = Array.isArray(b.channels) && b.channels.length
      ? b.channels.map(String)
      : monitor?.dispatchChannels || ['Notification Center', 'SMTP Email Relay', 'FortiSIEM'];
    const triggerMode = b.autoTriggered ? 'AUTO_THRESHOLD_BREACH' : 'MANUAL_ESCALATION';
    const dispatchedAt = new Date().toISOString();
    const reason =
      String(b.reason || '').trim() ||
      (responseTimeMs > responseThresholdMs
        ? `Response latency ${responseTimeMs}ms exceeded ${responseThresholdMs}ms threshold (+${responseTimeMs - responseThresholdMs}ms)`
        : `Availability ${uptimePct}% below ${targetSlaPct}% contractual SLA`);

    if (monitor) {
      monitor.responseTimeMs = responseTimeMs;
      monitor.responseThresholdMs = responseThresholdMs;
      monitor.uptimePct = uptimePct;
      monitor.breachStatus = isBreached ? 'BREACHED' : 'COMPLIANT';
      monitor.lastCheckedAt = dispatchedAt;
      if (isBreached || !b.statusOnly) {
        monitor.breachCount = (monitor.breachCount || 0) + (isBreached ? 1 : 0);
        monitor.lastDispatchedAt = dispatchedAt;
      }
    }

    if (b.statusOnly) {
      persistState();
      return res.json({ monitor, vendorSlaMonitors: p.vendorSlaMonitors, vendorSlaDispatches: p.vendorSlaDispatches });
    }

    if (connectorDispatcher) {
      connectorDispatcher
        .dispatch('INT-SMTP', 'VENDOR_SLA_BREACH_ALERT', {
          vendorId,
          vendorName,
          responseTimeMs,
          responseThresholdMs,
          uptimePct,
          reason,
          dispatchedAt,
        })
        .catch(() => {});
      connectorDispatcher
        .dispatch('INT-SIEM', 'VENDOR_SLA_BREACH_ALERT', {
          vendorId,
          vendorName,
          responseTimeMs,
          responseThresholdMs,
          severity: 'CRITICAL',
          dispatchedAt,
        })
        .catch(() => {});
    }

    const receipt = {
      id: `DSP-${String(p.vendorSlaDispatches.length + 1).padStart(4, '0')}`,
      vendorId,
      vendorName,
      severity: responseTimeMs > responseThresholdMs * 1.25 || uptimePct < targetSlaPct - 0.5 ? 'CRITICAL' : 'HIGH',
      responseTimeMs,
      responseThresholdMs,
      uptimePct,
      triggerMode,
      channels,
      actor: req.authUser?.email || 'sla-monitor@bitscom.local',
      dispatchedAt,
      deliveryStatus: 'DISPATCHED',
      reason,
    };
    p.vendorSlaDispatches.unshift(receipt);
    if (p.vendorSlaDispatches.length > 80) {
      p.vendorSlaDispatches = p.vendorSlaDispatches.slice(0, 80);
    }

    const ledgerEvent = auditLedger.append({
      actor: req.authUser?.email || 'sla-monitor@bitscom.local',
      actorRole: req.authUser?.role || 'Risk Owner',
      action: 'VENDOR_SLA_BREACH_DISPATCH',
      resourceType: 'THIRD_PARTY_SLA',
      resourceId: vendorId,
      outcome: 'DISPATCHED',
      details: `${vendorName}: ${reason} -> [${channels.join(', ')}]`,
    });

    persistState();
    res.status(201).json({
      receipt,
      monitor,
      vendorSlaMonitors: p.vendorSlaMonitors,
      vendorSlaDispatches: p.vendorSlaDispatches,
      ledgerEvent,
    });
  });

  // Knowledge Base & SOP Repository: Create Article
  app.post('/api/v1/platform/knowledge', (req, res) => {
    const p = getP();
    const title = String(req.body?.title || '').trim();
    const summary = String(req.body?.summary || '').trim();
    if (!title || !summary) return res.status(400).json({ error: 'Title and summary are required.' });
    const article = {
      id: `${req.body?.type === 'SOP' ? 'SOP' : 'KB'}-${String(10 + p.knowledgeArticles.length).padStart(3, '0')}`,
      type: req.body?.type === 'SOP' ? 'SOP' : 'KB',
      title,
      category: String(req.body?.category || 'Governance & Operations'),
      author: req.authUser.displayName,
      updatedAt: new Date().toISOString(),
      views: 1,
      summary,
    };
    p.knowledgeArticles.unshift(article);
    persistState();
    res.status(201).json(article);
  });

  // Admin: System Settings Update
  app.put('/api/v1/platform/settings', requireAdmin, (req, res) => {
    const p = getP();
    const b = req.body || {};
    if (b.organizationName) p.systemSettings.organizationName = String(b.organizationName).slice(0, 120);
    if (Number.isFinite(Number(b.slaCriticalMinutes))) p.systemSettings.slaCriticalMinutes = Math.max(15, Number(b.slaCriticalMinutes));
    if (Number.isFinite(Number(b.slaHighMinutes))) p.systemSettings.slaHighMinutes = Math.max(30, Number(b.slaHighMinutes));
    if (typeof b.enforceMfaAllRoles === 'boolean') p.systemSettings.enforceMfaAllRoles = b.enforceMfaAllRoles;
    if (typeof b.blackoutStrictMode === 'boolean') p.systemSettings.blackoutStrictMode = b.blackoutStrictMode;
    if (typeof b.aiHumanApprovalRequired === 'boolean') p.systemSettings.aiHumanApprovalRequired = b.aiHumanApprovalRequired;
    auditLedger.append({
      actor: req.authUser.email,
      actorRole: req.authUser.role,
      action: 'SYSTEM_SETTINGS_UPDATED',
      resourceType: 'PLATFORM_ADMIN',
      resourceId: 'settings',
      outcome: 'SUCCESS',
      details: `Updated platform configuration (${p.systemSettings.organizationName})`,
    });
    persistState();
    res.json(p.systemSettings);
  });

  // Reset / export helper
  return {
    computeExecutiveKpis,
    buildDeterministicAiInsights,
    normalizePlatformSnapshot: (snap) => {
      const base = createInitialPlatformData();
      if (!snap || typeof snap !== 'object') return base;
      const merged = { ...base, ...snap };
      if (!Array.isArray(merged.vendorRiskAuditLog) || merged.vendorRiskAuditLog.length === 0) {
        merged.vendorRiskAuditLog = base.vendorRiskAuditLog;
      }
      if (!Array.isArray(merged.vendorSlaMonitors) || merged.vendorSlaMonitors.length === 0) {
        merged.vendorSlaMonitors = base.vendorSlaMonitors;
      }
      if (!Array.isArray(merged.vendorSlaDispatches)) {
        merged.vendorSlaDispatches = base.vendorSlaDispatches;
      }
      setPlatformData(merged);
      return getP();
    },
  };
}
