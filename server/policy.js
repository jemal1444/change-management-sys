const QUORUM_CHANGE_TYPES = new Set(['MAJOR', 'CORE_BANKING', 'SECURITY']);

export const STANDARD_CHANGE_CATALOG = [
  {
    id: 'STD-TLS-01',
    title: 'Routine TLS / mTLS Certificate Renewal (Pre-Approved)',
    category: 'Digital Channels & API',
    businessService: 'Digital Banking',
    affectedSystem: 'API-GW-PROD',
    affectedAssets: 'API-GW-PROD-01, API-GW-PROD-02',
    expiryDate: '2027-06-30',
    riskMatrix: { systemTier: 2, serviceOutage: 1, rollbackComplexity: 1, securityDataScope: 2 },
    implementationPlan:
      '1. Stage renewed signed X.509 certificate in HSM/vault. 2. Hot-reload ingress TLS listener. 3. Verify OCSP stapling & mTLS chain.',
    rollbackPlan: 'Revert active certificate symlink to previous valid PEM bundle within 2 minutes.',
    postChangeValidation: 'SSL handshake check across 4 edge VIPs; zero TLS alert spikes in SIEM.',
  },
  {
    id: 'STD-OS-02',
    title: 'Pre-Tested Monthly OS / Middleware Minor Security Patch',
    category: 'OS & Middleware',
    businessService: 'Enterprise Infrastructure',
    affectedSystem: 'Secondary App Tier',
    affectedAssets: 'APP-SEC-01, APP-SEC-02',
    expiryDate: '2027-06-30',
    riskMatrix: { systemTier: 2, serviceOutage: 1, rollbackComplexity: 1, securityDataScope: 1 },
    implementationPlan:
      '1. Snapshot VM. 2. Drain load balancer node. 3. Apply approved OS/JVM patchset. 4. Rejoin pool & validate health probe.',
    rollbackPlan: 'Restore pre-patch VM snapshot and re-register node in load balancer pool (<5 mins).',
    postChangeValidation: 'Qualys agent rescan confirms CVE closure; synthetic API latency < 45ms.',
  },
  {
    id: 'STD-MON-03',
    title: 'Read-Only Telemetry & SIEM Log Forwarder Rule Tuning',
    category: 'Security Patch',
    businessService: 'Cybersecurity Operations',
    affectedSystem: 'SIEM / Log Collector',
    affectedAssets: 'SIEM-COLL-01, SIEM-COLL-02',
    expiryDate: '2027-06-30',
    riskMatrix: { systemTier: 1, serviceOutage: 1, rollbackComplexity: 1, securityDataScope: 2 },
    implementationPlan:
      '1. Export current collector YAML. 2. Deploy signed parser update. 3. Reload syslog/CEF forwarder.',
    rollbackPlan: 'Restore exported collector YAML config and reload daemon (<3 mins).',
    postChangeValidation: 'Verify EPS ingestion rate steady and zero dropped parser events for 15 mins.',
  },
  {
    id: 'STD-DB-04',
    title: 'Non-Locking Database Statistics & Read-Replica Index Maintenance',
    category: 'Database',
    businessService: 'Core Banking Reporting',
    affectedSystem: 'Reporting Read-Replica DB',
    affectedAssets: 'RPT-DB-REPL-01',
    expiryDate: '2027-06-30',
    riskMatrix: { systemTier: 2, serviceOutage: 1, rollbackComplexity: 2, securityDataScope: 1 },
    implementationPlan:
      '1. Confirm replication lag < 500ms. 2. Execute online DBMS_STATS gather on reporting tables.',
    rollbackPlan: 'Cancel DBMS_STATS job and restore prior optimizer statistics snapshot.',
    postChangeValidation: 'Verify BI reporting queries & zero lock contention on standby.',
  },
];

export const BANKING_FREEZE_WINDOWS = [
  {
    id: 'BLK-EOD',
    title: 'Daily Core Banking EOD Settlement Freeze',
    window: 'Daily 22:00 – 00:30 UTC (01:00 – 03:30 EAT)',
    type: 'DAILY_EOD',
    scope: 'Core Banking, GL & SWIFT Settlement',
    reason: 'Batch ledger close, GL reconciliation & central clearing cut-off',
  },
  {
    id: 'BLK-SAL',
    title: 'Monthly Payroll & Salary Peak Freeze',
    window: '25th – 28th of Month',
    type: 'PAYROLL_PEAK',
    scope: 'Digital Banking, Core Banking & ATM Switch',
    reason: 'Peak salary-day mobile transfers, USSD & card switching throughput',
  },
  {
    id: 'BLK-MEC',
    title: 'Month-End Financial Close & Regulatory Reporting',
    window: 'Last 2 Days of Month',
    type: 'MONTH_END',
    scope: 'Core Banking, Oracle DB & Reporting',
    reason: 'Monthly NBE regulatory reporting & branch balance-sheet close',
  },
  {
    id: 'BLK-DR',
    title: 'Weekly DR Replication & Failover Drill Window',
    window: 'Sundays 02:00 – 06:00 UTC',
    type: 'DR_EXERCISE',
    scope: 'DR Standby, SAN Replication & Core Switches',
    reason: 'Protected disaster recovery readiness testing; non-DR changes restricted',
  },
  {
    id: 'BLK-YEC',
    title: 'Year-End Financial Close Blackout',
    window: 'Dec 29 – Jan 03',
    type: 'YEAR_END',
    scope: 'All Tier-0 Banking Systems',
    reason: 'Annual audited financial close (ECAB Emergency Authorization Only)',
  },
];

export const GO_NO_GO_CHECKLIST_ITEMS = [
  { id: 'GNG-01', label: 'All required approvals completed' },
  { id: 'GNG-02', label: 'Implementation runbook approved' },
  { id: 'GNG-03', label: 'Implementer and validator assigned' },
  { id: 'GNG-04', label: 'Pre-change backup verified' },
  { id: 'GNG-05', label: 'Rollback plan reviewed and available' },
  { id: 'GNG-06', label: 'Testing and UAT signed off' },
  { id: 'GNG-07', label: 'Security clearance completed' },
  { id: 'GNG-08', label: 'Affected teams and business owners notified' },
  { id: 'GNG-09', label: 'Monitoring and support teams ready' },
  { id: 'GNG-10', label: 'Dependencies and vendor support confirmed' },
  { id: 'GNG-11', label: 'Change calendar and freeze check passed' },
  { id: 'GNG-12', label: 'DR and recovery arrangements confirmed where applicable' },
];

export const IS_SECURITY_CHECK_ITEMS = [
  'Access control & privileged account least-privilege verified',
  'Authentication / MFA enforcement preserved',
  'Authorization roles & Segregation of Duties intact',
  'Network segmentation, routing & firewall policies reviewed',
  'Known vulnerabilities remediated / zero new CVEs introduced',
  'Application security / SAST-DAST testing completed',
  'Sensitive data / customer PII / PAN protection verified',
  'TLS, certificates, HSM & encryption key controls validated',
  'FortiSIEM security monitoring & audit logging operational',
  'PCI-DSS / SWIFT CSP / NBE / ISO 27001 compliance checked',
  'Third-party external access & trust boundaries assessed',
  'DR & security resilience not degraded',
];

export const POST_IMPL_VERIFICATION_AREAS = [
  { key: 'application', label: 'Application', check: 'Application starts and functions correctly' },
  { key: 'infrastructure', label: 'Infrastructure', check: 'Server, VM and service health nominal' },
  { key: 'database', label: 'Database', check: 'Connectivity, cluster sync and DB health OK' },
  { key: 'network', label: 'Network', check: 'Routing, firewall rules and connectivity verified' },
  { key: 'security', label: 'Security', check: 'Access control, logs and security alerts clean' },
  { key: 'api', label: 'API', check: 'Integration endpoints and partner webhooks healthy' },
  { key: 'banking', label: 'Banking / GL', check: 'Transaction processing & ledger reconciliation balanced' },
  { key: 'dr', label: 'DR Readiness', check: 'Data Guard / SAN replication lag within RPO' },
  { key: 'performance', label: 'Performance', check: 'Response time p99 and throughput within baseline' },
  { key: 'monitoring', label: 'Monitoring', check: 'FortiSIEM, Zabbix & Wazuh telemetry operational' },
];

export const PIR_ASSESSMENT_QUESTIONS = [
  { key: 'qSuccess', label: 'Was implementation successful?' },
  { key: 'qScopeMaintained', label: 'Was the approved scope maintained?' },
  { key: 'qWindowRespected', label: 'Was the approved window respected?' },
  { key: 'qDowntimeWithinExp', label: 'Was downtime within expectations?' },
  { key: 'qValidationPassed', label: 'Did all validation tests pass?' },
  { key: 'qNoIncident', label: 'No change-induced incident occurred?' },
  { key: 'qNoRollback', label: 'Completed without requiring rollback?' },
  { key: 'qSecurityMaintained', label: 'Were security controls maintained?' },
  { key: 'qRecordsUpdated', label: 'Were all CMDB & runbook records updated?' },
  { key: 'qNoCorrectiveAction', label: 'Closed cleanly without open corrective actions?' },
];

function clampFactor(val, fallback = 2) {
  const n = Number.parseInt(String(val ?? fallback), 10);
  if (Number.isNaN(n)) return fallback;
  return Math.max(1, Math.min(4, n));
}

export function evaluateMandatoryEscalationRules(change = {}) {
  const hay = `${change.changeCategory || ''} ${change.changeType || ''} ${change.businessService || ''} ${change.affectedSystem || ''} ${change.regulatoryScope || ''} ${change.title || ''} ${change.description || ''}`.toLowerCase();
  const rules = [];
  const specialistApprovers = new Set();

  if (
    change.changeType === 'CORE_BANKING' ||
    hay.includes('cbs') ||
    hay.includes('core banking') ||
    hay.includes('ledger')
  ) {
    rules.push('CBS Ledger Rule: Business, DBA & Executive scrutiny mandatory even if numeric score is low.');
    specialistApprovers.add('Head of Core Banking');
    specialistApprovers.add('DBA Head');
  }
  if (hay.includes('encrypt') || hay.includes('hsm') || hay.includes('key') || hay.includes('tls') || hay.includes('kms')) {
    rules.push('Key Management Rule: Security Architecture & HSM Dual-Custody approval required.');
    specialistApprovers.add('Security Architecture & HSM Key Custodian');
  }
  if (hay.includes('swift') || hay.includes('pci') || hay.includes('payment') || hay.includes('atm') || hay.includes('switch')) {
    rules.push('Payment & PCI Boundary Rule: Payment Security & Regulatory Compliance specialist review required.');
    specialistApprovers.add('Payment & SWIFT CSP Specialist');
  }
  if (change.drStandbyConfirmed === false || hay.includes('dr') || hay.includes('failover') || hay.includes('replication')) {
    rules.push('Operational Resilience Rule: Explicit DR & RPO/RTO recovery confirmation mandatory.');
    specialistApprovers.add('DR & Operational Resilience Lead');
  }

  return {
    triggered: rules.length > 0,
    rules,
    specialistApprovers: Array.from(specialistApprovers),
    mandatoryCabRequired: rules.length > 0 && change.changeType !== 'STANDARD',
  };
}

export function calculateChangeRiskMatrix({
  systemTier = 2,
  serviceOutage = 2,
  rollbackComplexity = 2,
  securityDataScope = 2,
  changeType = 'NORMAL',
  changeCategory = '',
  businessService = '',
  affectedSystem = '',
  regulatoryScope = '',
  title = '',
} = {}) {
  const st = clampFactor(systemTier, 2);
  const so = clampFactor(serviceOutage, 2);
  const rc = clampFactor(rollbackComplexity, 2);
  const sd = clampFactor(securityDataScope, 2);
  const score = st + so + rc + sd;
  const normalizedType = String(changeType || 'NORMAL').toUpperCase();

  let level = 'LOW';
  let routingTier = '4-6 Points (Low Risk)';
  let routingSummary =
    normalizedType === 'STANDARD'
      ? 'Auto-routed (Pre-Approved Standard Change)'
      : normalizedType === 'EXPEDITED'
      ? 'Expedited SLA Track: Team Lead + Change Manager (controls preserved)'
      : 'Team Lead + Change Manager approval';
  let requiredApprovers =
    normalizedType === 'STANDARD'
      ? ['Pre-Approved Catalog Rule', 'Change Manager Notification']
      : ['Team Lead', 'Change Manager'];
  let cabQuorum = 1;
  let requiresFullCab = false;
  let requiresDrStandby = false;

  if (score >= 14) {
    level = 'CRITICAL';
    routingTier = '14-16 Points (Critical Risk)';
    routingSummary =
      'Full CAB + CISO + CIO/Head of IT + mandatory DR standby confirmation';
    requiredApprovers = [
      'Full CAB Board (2-vote quorum)',
      'CISO',
      'CIO / Head of IT',
      'Mandatory DR Standby Confirmation',
    ];
    cabQuorum = 2;
    requiresFullCab = true;
    requiresDrStandby = true;
  } else if (score >= 11) {
    level = 'HIGH';
    routingTier = '11-13 Points (High Risk)';
    routingSummary =
      'Full CAB Review + InfoSec Lead + Infrastructure/App Head + Business Owner';
    requiredApprovers = [
      'Full CAB Review (2-vote quorum)',
      'InfoSec Lead',
      'Infrastructure / App Head',
      'Business Owner',
    ];
    cabQuorum = 2;
    requiresFullCab = true;
  } else if (score >= 7) {
    level = 'MEDIUM';
    routingTier = '7-10 Points (Medium Risk)';
    routingSummary =
      normalizedType === 'EXPEDITED'
        ? 'Expedited Track: Technical Lead + InfoSec Reviewer + CAB/Delegated Approval'
        : 'Technical Lead + InfoSec Reviewer + CAB Approval';
    requiredApprovers = ['Technical Lead', 'InfoSec Reviewer', 'CAB Approval'];
    cabQuorum = QUORUM_CHANGE_TYPES.has(normalizedType) ? 2 : 1;
    requiresFullCab = true;
  }

  const escalation = evaluateMandatoryEscalationRules({
    changeType: normalizedType,
    changeCategory,
    businessService,
    affectedSystem,
    regulatoryScope,
    title,
  });

  if (escalation.specialistApprovers.length > 0 && normalizedType !== 'STANDARD') {
    for (const ap of escalation.specialistApprovers) {
      if (!requiredApprovers.includes(ap)) {
        requiredApprovers.push(ap);
      }
    }
    if (escalation.mandatoryCabRequired && !requiresFullCab) {
      requiresFullCab = true;
      cabQuorum = Math.max(cabQuorum, 2);
      routingSummary = `${routingSummary} · Escalated by Banking Rule (${escalation.specialistApprovers.join(', ')})`;
    }
  }

  return {
    factors: {
      systemTier: st,
      serviceOutage: so,
      rollbackComplexity: rc,
      securityDataScope: sd,
    },
    score,
    level,
    routingTier,
    routingSummary,
    requiredApprovers,
    cabQuorum,
    requiresFullCab,
    requiresDrStandby,
    escalationRules: escalation.rules,
  };
}

export function getRequiredCabQuorum(change) {
  const type = String(change?.changeType || '').toUpperCase();
  const priority = String(change?.priority || '').toUpperCase();
  const riskScore = Number(change?.riskScore || 0);
  if (QUORUM_CHANGE_TYPES.has(type) || priority === 'CRITICAL' || riskScore >= 11) {
    return 2;
  }
  return 1;
}

export function isCoreBankingChange(change = {}) {
  const t = String(change.changeType || '').toUpperCase();
  const text = `${change.changeCategory || ''} ${change.businessService || ''} ${change.affectedSystem || ''} ${change.affectedAssets || ''}`.toLowerCase();
  return (
    t === 'CORE_BANKING' ||
    t === 'DATABASE' ||
    text.includes('core banking') ||
    text.includes('cbs') ||
    text.includes('swift') ||
    text.includes('payment switch') ||
    text.includes('atm switch') ||
    text.includes('oracle')
  );
}

export function checkFreezeCollision(plannedStart, plannedEnd, changeType) {
  if (!plannedStart || !plannedEnd) return null;
  const start = new Date(plannedStart);
  const end = new Date(plannedEnd);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return { code: 'INVALID_WINDOW', message: 'Planned end must be later than planned start.' };
  }

  const isEmergency = String(changeType || '').toUpperCase() === 'EMERGENCY';
  if (isEmergency) return null;

  // 1) Daily Core Banking EOD Settlement Freeze (22:00 - 00:30 UTC)
  const startMinutes = start.getUTCHours() * 60 + start.getUTCMinutes();
  const endMinutes = end.getUTCHours() * 60 + end.getUTCMinutes();
  const hitsEod =
    startMinutes >= 22 * 60 ||
    startMinutes < 30 ||
    endMinutes > 22 * 60 ||
    endMinutes <= 30;
  if (hitsEod) {
    return {
      code: 'BLK-EOD',
      message: 'Window collides with Daily Core Banking EOD Settlement Freeze (22:00–00:30 UTC).',
    };
  }

  // 2) Monthly Payroll & Salary Peak Freeze (25th - 28th of Month)
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();
  if ((startDay >= 25 && startDay <= 28) || (endDay >= 25 && endDay <= 28)) {
    return {
      code: 'BLK-SAL',
      message: 'Window collides with Monthly Payroll & Salary Peak Freeze (25th–28th UTC).',
    };
  }

  // 3) Year-End Financial Close Blackout (Dec 29 - Jan 03)
  const checkYearEnd = (d) =>
    (d.getUTCMonth() === 11 && d.getUTCDate() >= 29) ||
    (d.getUTCMonth() === 0 && d.getUTCDate() <= 3);
  if (checkYearEnd(start) || checkYearEnd(end)) {
    return {
      code: 'BLK-YEC',
      message: 'Window collides with Year-End Financial Close Blackout (Dec 29 – Jan 03).',
    };
  }

  // 4) Weekly Sunday DR Exercise Window (02:00 - 06:00 UTC)
  const hitsSundayDr = (d) => {
    if (d.getUTCDay() !== 0) return false;
    const mins = d.getUTCHours() * 60 + d.getUTCMinutes();
    return mins >= 120 && mins < 360;
  };
  if (hitsSundayDr(start) || hitsSundayDr(end)) {
    return {
      code: 'BLK-DR',
      message: 'Window overlaps Weekly Sunday DR Replication Exercise Window (02:00–06:00 UTC).',
    };
  }

  return null;
}

export function detectBlackoutAndScheduleCollision({
  plannedStart,
  plannedEnd,
  changeType,
  affectedSystem,
  changeId,
  existingChanges = [],
}) {
  if (!plannedStart || !plannedEnd) return null;
  const start = new Date(plannedStart);
  const end = new Date(plannedEnd);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return { code: 'INVALID_WINDOW', message: 'Planned end must be later than planned start.' };
  }

  const freeze = checkFreezeCollision(plannedStart, plannedEnd, changeType);
  if (freeze) return freeze;

  // Overlapping active/scheduled change on the same system
  const sys = String(affectedSystem || '').trim().toLowerCase();
  if (sys) {
    for (const other of existingChanges) {
      if (other.id === changeId) continue;
      if (!['SCHEDULED', 'IMPLEMENTING', 'APPROVED', 'READY_FOR_IMPL'].includes(other.status)) continue;
      if (String(other.affectedSystem || '').trim().toLowerCase() !== sys) continue;
      if (!other.plannedStart || !other.plannedEnd) continue;
      const oStart = new Date(other.plannedStart).getTime();
      const oEnd = new Date(other.plannedEnd).getTime();
      if (start.getTime() < oEnd && end.getTime() > oStart) {
        return {
          code: other.changeKey,
          message: `Maintenance window overlaps with ${other.changeKey} (${other.title}) on ${other.affectedSystem}.`,
        };
      }
    }
  }

  return null;
}

const CALENDAR_ACTIVE_STATUSES = new Set([
  'SUBMITTED',
  'INITIAL_REVIEW',
  'ASSESSMENT',
  'PENDING_APPROVAL',
  'DEFERRED',
  'APPROVED',
  'APPROVED_CONDITIONAL',
  'SCHEDULED',
  'READINESS_REVIEW',
  'READY_FOR_IMPL',
  'IMPLEMENTING',
  'VERIFYING',
]);

export function detectMasterCalendarConflicts(changes = []) {
  const active = changes.filter(
    (c) => CALENDAR_ACTIVE_STATUSES.has(c.status) && c.plannedStart && c.plannedEnd
  );
  const conflicts = [];
  const seenPairs = new Set();

  // Check freeze collisions on scheduled / active RFCs
  for (const chg of active) {
    const freeze = checkFreezeCollision(chg.plannedStart, chg.plannedEnd, chg.changeType);
    if (freeze) {
      conflicts.push({
        id: `CONF-FRZ-${chg.changeKey}`,
        type: 'FREEZE_COLLISION',
        severity: 'CRITICAL',
        code: freeze.code,
        primaryChangeKey: chg.changeKey,
        primaryChangeId: chg.id,
        secondaryChangeKey: null,
        secondaryChangeId: null,
        systemScope: chg.affectedSystem || chg.businessService || 'Core Banking',
        windowStart: chg.plannedStart,
        windowEnd: chg.plannedEnd,
        message: `${chg.changeKey} (${chg.title}): ${freeze.message}`,
      });
    }
  }

  // Pairwise schedule & concurrent Core Banking conflict checks
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const aStart = new Date(a.plannedStart).getTime();
      const aEnd = new Date(a.plannedEnd).getTime();
      const bStart = new Date(b.plannedStart).getTime();
      const bEnd = new Date(b.plannedEnd).getTime();
      if (Number.isNaN(aStart) || Number.isNaN(bStart)) continue;

      const overlaps = aStart < bEnd && aEnd > bStart;
      const gapMs = overlaps
        ? 0
        : Math.min(Math.abs(bStart - aEnd), Math.abs(aStart - bEnd));

      const pairKey = [a.changeKey, b.changeKey].sort().join('::');
      if (seenPairs.has(pairKey)) continue;

      const sameSystem =
        a.affectedSystem &&
        b.affectedSystem &&
        a.affectedSystem.trim().toLowerCase() === b.affectedSystem.trim().toLowerCase();
      const sameService =
        a.businessService &&
        b.businessService &&
        a.businessService.trim().toLowerCase() === b.businessService.trim().toLowerCase();
      const bothCore = isCoreBankingChange(a) && isCoreBankingChange(b);

      if (overlaps && sameSystem) {
        seenPairs.add(pairKey);
        conflicts.push({
          id: `CONF-SYS-${a.changeKey}-${b.changeKey}`,
          type: 'SAME_ASSET_COLLISION',
          severity: 'CRITICAL',
          code: 'CI_OVERLAP',
          primaryChangeKey: a.changeKey,
          primaryChangeId: a.id,
          secondaryChangeKey: b.changeKey,
          secondaryChangeId: b.id,
          systemScope: a.affectedSystem || 'Shared CI',
          windowStart: new Date(Math.max(aStart, bStart)).toISOString(),
          windowEnd: new Date(Math.min(aEnd, bEnd)).toISOString(),
          message: `Same-CI Collision: ${a.changeKey} and ${b.changeKey} overlap on ${a.affectedSystem}.`,
        });
      } else if (overlaps && bothCore) {
        seenPairs.add(pairKey);
        conflicts.push({
          id: `CONF-CORE-${a.changeKey}-${b.changeKey}`,
          type: 'CONCURRENT_CORE_BANKING',
          severity: 'CRITICAL',
          code: 'CORE_CONCURRENT',
          primaryChangeKey: a.changeKey,
          primaryChangeId: a.id,
          secondaryChangeKey: b.changeKey,
          secondaryChangeId: b.id,
          systemScope: `${a.affectedSystem || a.businessService} vs ${b.affectedSystem || b.businessService}`,
          windowStart: new Date(Math.max(aStart, bStart)).toISOString(),
          windowEnd: new Date(Math.min(aEnd, bEnd)).toISOString(),
          message: `Concurrent Core Banking Conflict: ${a.changeKey} (${a.affectedSystem}) and ${b.changeKey} (${b.affectedSystem}) overlap in production maintenance window.`,
        });
      } else if (overlaps && sameService) {
        seenPairs.add(pairKey);
        conflicts.push({
          id: `CONF-SVC-${a.changeKey}-${b.changeKey}`,
          type: 'SAME_SERVICE_OVERLAP',
          severity: 'HIGH',
          code: 'SERVICE_OVERLAP',
          primaryChangeKey: a.changeKey,
          primaryChangeId: a.id,
          secondaryChangeKey: b.changeKey,
          secondaryChangeId: b.id,
          systemScope: a.businessService || 'Shared Service',
          windowStart: new Date(Math.max(aStart, bStart)).toISOString(),
          windowEnd: new Date(Math.min(aEnd, bEnd)).toISOString(),
          message: `Business Service Overlap: ${a.changeKey} and ${b.changeKey} simultaneously modify ${a.businessService}.`,
        });
      } else if (!overlaps && gapMs < 60 * 60_000 && (bothCore || sameService || sameSystem)) {
        seenPairs.add(pairKey);
        const gapMins = Math.round(gapMs / 60_000);
        conflicts.push({
          id: `CONF-BUF-${a.changeKey}-${b.changeKey}`,
          type: 'SEPARATION_BUFFER',
          severity: 'WARN',
          code: 'BUFFER_LT_60M',
          primaryChangeKey: a.changeKey,
          primaryChangeId: a.id,
          secondaryChangeKey: b.changeKey,
          secondaryChangeId: b.id,
          systemScope: a.businessService || 'Core Banking',
          windowStart: a.plannedStart,
          windowEnd: b.plannedEnd,
          message: `Insufficient Separation (${gapMins}m < 60m buffer): ${a.changeKey} and ${b.changeKey} run back-to-back on dependent core services.`,
        });
      }
    }
  }

  return conflicts;
}

export function simulateCalendarWindow({
  plannedStart,
  plannedEnd,
  changeType = 'CORE_BANKING',
  changeCategory = 'Core Banking',
  businessService = 'Core Banking',
  affectedSystem = '',
  changeId = null,
  existingChanges = [],
}) {
  if (!plannedStart || !plannedEnd) {
    return { clear: false, freeze: null, conflicts: [], message: 'Select Planned Start and End timestamps.' };
  }
  const freeze = checkFreezeCollision(plannedStart, plannedEnd, changeType);
  const candidate = {
    id: changeId || '__SIMULATION__',
    changeKey: 'PROPOSED-WINDOW',
    title: 'Proposed Maintenance Window',
    changeType,
    changeCategory,
    businessService,
    affectedSystem,
    status: 'SCHEDULED',
    plannedStart,
    plannedEnd,
  };
  const filtered = existingChanges.filter((c) => c.id !== changeId);
  const allConflicts = detectMasterCalendarConflicts([candidate, ...filtered]).filter(
    (conf) => conf.primaryChangeKey === 'PROPOSED-WINDOW' || conf.secondaryChangeKey === 'PROPOSED-WINDOW'
  );
  const hasCritical = Boolean(freeze) || allConflicts.some((c) => c.severity === 'CRITICAL');
  return {
    clear: !hasCritical && allConflicts.length === 0,
    blocking: hasCritical,
    freeze,
    conflicts: allConflicts,
    message: freeze
      ? freeze.message
      : allConflicts.length > 0
      ? allConflicts[0].message
      : 'Proposed maintenance window is clear of blackouts, EOD settlement, and concurrent Core Banking conflicts.',
  };
}
