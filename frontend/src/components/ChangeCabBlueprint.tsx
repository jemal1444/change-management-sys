import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  FileCheck2,
  FileDown,
  Layers,
  LockKeyhole,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import type {
  CabChangeItem,
  ChangePirRecord,
  ChangeRiskMatrixResult,
} from '../api';
import type {
  CabAgendaPack,
  ChangeRiskMatrixFactors,
  StandardChangeTemplate,
} from '../changeApi';
import type { CmdbAsset } from '../enterpriseApi';

export const CHANGE_CATEGORIES = [
  'Core Banking',
  'Payment Switch',
  'Database',
  'Network & Firewall',
  'Digital Channels & API',
  'OS & Middleware',
  'Security Patch',
] as const;

export const BANKING_RISK_MATRIX_ROWS = [
  {
    key: 'systemTier' as const,
    label: 'System Tier',
    options: [
      { pts: 1, title: 'Low (1 pt)', desc: 'Internal non-critical tools' },
      { pts: 2, title: 'Medium (2 pts)', desc: 'Secondary apps, reporting' },
      { pts: 3, title: 'High (3 pts)', desc: 'Digital banking, APIs, ATM/POS' },
      { pts: 4, title: 'Critical (4 pts)', desc: 'Core Banking, Oracle DB, SWIFT, Switch' },
    ],
  },
  {
    key: 'serviceOutage' as const,
    label: 'Service Outage',
    options: [
      { pts: 1, title: 'Low (1 pt)', desc: 'Zero downtime (hot deploy)' },
      { pts: 2, title: 'Medium (2 pts)', desc: '< 15 mins / single node' },
      { pts: 3, title: 'High (3 pts)', desc: '15–60 mins / partial outage' },
      { pts: 4, title: 'Critical (4 pts)', desc: '> 60 mins / full service outage' },
    ],
  },
  {
    key: 'rollbackComplexity' as const,
    label: 'Rollback Complexity',
    options: [
      { pts: 1, title: 'Low (1 pt)', desc: 'Automated / < 5 mins' },
      { pts: 2, title: 'Medium (2 pts)', desc: 'Manual script / 5–15 mins' },
      { pts: 3, title: 'High (3 pts)', desc: 'Complex restore / 15–45 mins' },
      { pts: 4, title: 'Critical (4 pts)', desc: 'DB restore / irreversible schema change' },
    ],
  },
  {
    key: 'securityDataScope' as const,
    label: 'Security & Data Scope',
    options: [
      { pts: 1, title: 'Low (1 pt)', desc: 'No PII or config change' },
      { pts: 2, title: 'Medium (2 pts)', desc: 'Internal config / access rules' },
      { pts: 3, title: 'High (3 pts)', desc: 'Firewall/WAF/TLS or PII access' },
      { pts: 4, title: 'Critical (4 pts)', desc: 'Encryption keys, ledger logic, PCI zone' },
    ],
  },
];

export const EIGHT_STATE_BANKING_FLOW = [
  { key: 'DRAFT', label: '1. Draft', match: ['DRAFT'] },
  { key: 'PRECHECK', label: '2. Tech & InfoSec Pre-Check', match: ['SUBMITTED', 'ASSESSMENT', 'ASSESSMENT_IN_PROGRESS'] },
  { key: 'CAB_QUEUE', label: '3. Scheduled for CAB', match: ['PENDING_APPROVAL'] },
  { key: 'CAB_DECIDED', label: '4. CAB Approved / Rejected / Deferred', match: ['APPROVED', 'REJECTED', 'DEFERRED'] },
  { key: 'READY', label: '5. Ready for Implementation', match: ['SCHEDULED'] },
  { key: 'IN_PROGRESS', label: '6. In Progress', match: ['IMPLEMENTING', 'IMPLEMENTED'] },
  { key: 'PIR', label: '7. Verification & PIR', match: ['VERIFYING', 'FAILED', 'ROLLED_BACK'] },
  { key: 'CLOSED', label: '8. Closed', match: ['COMPLETED', 'CLOSED'] },
];

export function computeClientRiskMatrix(
  factors: ChangeRiskMatrixFactors,
  changeType: string
): ChangeRiskMatrixResult {
  const st = Math.max(1, Math.min(4, Number(factors.systemTier || 2)));
  const so = Math.max(1, Math.min(4, Number(factors.serviceOutage || 2)));
  const rc = Math.max(1, Math.min(4, Number(factors.rollbackComplexity || 2)));
  const sd = Math.max(1, Math.min(4, Number(factors.securityDataScope || 2)));
  const score = st + so + rc + sd;
  const normalizedType = String(changeType || 'NORMAL').toUpperCase();

  if (score >= 14) {
    return {
      factors: { systemTier: st, serviceOutage: so, rollbackComplexity: rc, securityDataScope: sd },
      score,
      level: 'CRITICAL',
      routingTier: '14–16 Points (Critical Risk)',
      routingSummary: 'Full CAB + CISO + CIO/Head of IT + mandatory DR standby confirmation',
      requiredApprovers: [
        'Full CAB Board (2-vote quorum)',
        'CISO',
        'CIO / Head of IT',
        'Mandatory DR Standby Confirmation',
      ],
      cabQuorum: 2,
      requiresFullCab: true,
      requiresDrStandby: true,
    };
  }
  if (score >= 11) {
    return {
      factors: { systemTier: st, serviceOutage: so, rollbackComplexity: rc, securityDataScope: sd },
      score,
      level: 'HIGH',
      routingTier: '11–13 Points (High Risk)',
      routingSummary: 'Full CAB Review + InfoSec Lead + Infrastructure/App Head + Business Owner',
      requiredApprovers: [
        'Full CAB Review (2-vote quorum)',
        'InfoSec Lead',
        'Infrastructure / App Head',
        'Business Owner',
      ],
      cabQuorum: 2,
      requiresFullCab: true,
      requiresDrStandby: false,
    };
  }
  if (score >= 7) {
    return {
      factors: { systemTier: st, serviceOutage: so, rollbackComplexity: rc, securityDataScope: sd },
      score,
      level: 'MEDIUM',
      routingTier: '7–10 Points (Medium Risk)',
      routingSummary: 'Technical Lead + InfoSec Reviewer + CAB Approval',
      requiredApprovers: ['Technical Lead', 'InfoSec Reviewer', 'CAB Approval'],
      cabQuorum: ['MAJOR', 'CORE_BANKING', 'SECURITY'].includes(normalizedType) ? 2 : 1,
      requiresFullCab: true,
      requiresDrStandby: false,
    };
  }
  return {
    factors: { systemTier: st, serviceOutage: so, rollbackComplexity: rc, securityDataScope: sd },
    score,
    level: 'LOW',
    routingTier: '4–6 Points (Low Risk)',
    routingSummary:
      normalizedType === 'STANDARD'
        ? 'Auto-routed (Pre-Approved Standard Change)'
        : 'Team Lead + Change Manager approval',
    requiredApprovers:
      normalizedType === 'STANDARD'
        ? ['Pre-Approved Catalog Rule', 'Change Manager Notification']
        : ['Team Lead', 'Change Manager'],
    cabQuorum: 1,
    requiresFullCab: false,
    requiresDrStandby: false,
  };
}

function previewWindowFreezeCheck(plannedStart: string, plannedEnd: string, changeType: string) {
  if (!plannedStart || !plannedEnd) {
    return { clear: false, code: 'PENDING', message: 'Set Planned Start & End to validate banking freeze windows.' };
  }
  const s = new Date(plannedStart);
  const e = new Date(plannedEnd);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) {
    return { clear: false, code: 'INVALID', message: 'Planned End must be strictly later than Planned Start.' };
  }
  if (String(changeType).toUpperCase() === 'EMERGENCY') {
    return {
      clear: true,
      code: 'ECAB_BYPASS',
      message: 'Emergency (ECAB): Permitted during freeze windows with CISO/Director sign-off & mandatory PIR.',
    };
  }
  const startMin = s.getUTCHours() * 60 + s.getUTCMinutes();
  const endMin = e.getUTCHours() * 60 + e.getUTCMinutes();
  if (startMin >= 22 * 60 || startMin < 30 || endMin > 22 * 60 || endMin <= 30) {
    return {
      clear: false,
      code: 'BLK-EOD',
      message: 'Collision: Daily Core Banking EOD Settlement Freeze (22:00–00:30 UTC).',
    };
  }
  const sd = s.getUTCDate();
  const ed = e.getUTCDate();
  if ((sd >= 25 && sd <= 28) || (ed >= 25 && ed <= 28)) {
    return {
      clear: false,
      code: 'BLK-SAL',
      message: 'Collision: Monthly Payroll & Salary Peak Freeze (25th–28th of month).',
    };
  }
  const isYec = (d: Date) =>
    (d.getUTCMonth() === 11 && d.getUTCDate() >= 29) || (d.getUTCMonth() === 0 && d.getUTCDate() <= 3);
  if (isYec(s) || isYec(e)) {
    return {
      clear: false,
      code: 'BLK-YEC',
      message: 'Collision: Year-End Financial Close Blackout (Dec 29 – Jan 03).',
    };
  }
  return {
    clear: true,
    code: 'CLEAR',
    message: 'Freeze Check Passed: Window is clear of EOD settlement, payroll peak & year-end blackouts.',
  };
}

function toDatetimeLocalValue(offsetHours: number) {
  const dt = new Date(Date.now() + offsetHours * 3600_000);
  // pick safe non-EOD UTC hour (e.g., 10:00 UTC) when possible
  dt.setUTCHours(10 + (offsetHours % 4), 0, 0, 0);
  if (dt.getUTCDate() >= 25 && dt.getUTCDate() <= 28) {
    dt.setUTCDate(29);
  }
  return dt.toISOString().slice(0, 16);
}

export function BankingRfcFormModal({
  open,
  busy,
  currentUserEmail,
  cmdbAssets,
  standardCatalog,
  onClose,
  onSubmit,
}: {
  open: boolean;
  busy: boolean;
  currentUserEmail: string;
  cmdbAssets: CmdbAsset[];
  standardCatalog: StandardChangeTemplate[];
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [changeClass, setChangeClass] = useState<'STANDARD' | 'NORMAL' | 'EXPEDITED' | 'EMERGENCY'>('NORMAL');
  const [changeCategory, setChangeCategory] = useState<string>('Core Banking');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [currentStateDesc, setCurrentStateDesc] = useState('Baseline production configuration active');
  const [proposedStateDesc, setProposedStateDesc] = useState('Hardened target release deployed with zero ledger variance');
  const [expectedDowntimeMinutes, setExpectedDowntimeMinutes] = useState(0);
  const [dependencies, setDependencies] = useState('CBS Oracle Cluster, ActiveMQ Bus, SIEM Telemetry');
  const [requester, setRequester] = useState(currentUserEmail || 'change-requester@bank.local');
  const [implementer, setImplementer] = useState('core-sre-executor@bank.local');
  const [businessService, setBusinessService] = useState('Core Banking');
  const [affectedSystem, setAffectedSystem] = useState('CBS Oracle Cluster');
  const [affectedAssets, setAffectedAssets] = useState('CBS-DB-PROD-01 (10.10.20.11), CBS-DB-DR-01 (10.20.20.11)');
  const [environmentScope, setEnvironmentScope] = useState<'PROD' | 'DR' | 'PROD+DR'>('PROD+DR');
  const [businessImpact, setBusinessImpact] = useState('Rolling active-standby switchover; < 5 mins customer API degradation');
  const [businessJustification, setBusinessJustification] = useState('Central bank operational resilience & quarterly security baseline');
  const [regulatoryFlag, setRegulatoryFlag] = useState(true);
  const [regulatoryScope, setRegulatoryScope] = useState('Financial ledger integrity, PCI-DSS scope & SWIFT operational resilience');
  const [plannedStart, setPlannedStart] = useState(() => toDatetimeLocalValue(36));
  const [plannedEnd, setPlannedEnd] = useState(() => toDatetimeLocalValue(38));
  const [implementationPlan, setImplementationPlan] = useState('');
  const [backupVerified, setBackupVerified] = useState(true);
  const [backupSnapshotRef, setBackupSnapshotRef] = useState('SNAP-2026-PRE-CHG-01');
  const [rollbackPlan, setRollbackPlan] = useState('');
  const [backoutTriggerTime, setBackoutTriggerTime] = useState('T+20 mins or error rate > 0.5%');
  const [rollbackDuration, setRollbackDuration] = useState('15 mins');
  const [testPlan, setTestPlan] = useState('UAT GL & synthetic payment verification completed');
  const [uatSignoffRef, setUatSignoffRef] = useState('UAT-SIGN-2026-044');
  const [securityClearanceId, setSecurityClearanceId] = useState('SEC-CLR-2026-109');
  const [postChangeValidation, setPostChangeValidation] = useState(
    'API health checks 200 OK, ledger reconciliation balanced, zero critical SIEM alerts for 30m.'
  );
  const [drStandbyConfirmed, setDrStandbyConfirmed] = useState(true);
  const [matrixFactors, setMatrixFactors] = useState<ChangeRiskMatrixFactors>({
    systemTier: 4,
    serviceOutage: 2,
    rollbackComplexity: 3,
    securityDataScope: 3,
  });
  const [formError, setFormError] = useState('');

  const apiChangeType = useMemo(() => {
    if (changeClass === 'STANDARD') return 'STANDARD';
    if (changeClass === 'EMERGENCY') return 'EMERGENCY';
    if (changeClass === 'EXPEDITED') return 'EXPEDITED';
    if (changeCategory === 'Core Banking' || changeCategory === 'Payment Switch') return 'CORE_BANKING';
    if (changeCategory === 'Database') return 'DATABASE';
    if (changeCategory === 'Network & Firewall') return 'NETWORK';
    if (changeCategory === 'Digital Channels & API') return 'DIGITAL_BANKING';
    if (changeCategory === 'Security Patch') return 'SECURITY';
    return 'INFRASTRUCTURE';
  }, [changeClass, changeCategory]);

  const computedMatrix = useMemo(
    () => computeClientRiskMatrix(matrixFactors, apiChangeType),
    [matrixFactors, apiChangeType]
  );

  const mandatoryRules = useMemo(() => {
    const hay = `${changeCategory} ${businessService} ${affectedSystem} ${regulatoryScope} ${title}`.toLowerCase();
    const rules: string[] = [];
    if (hay.includes('core banking') || hay.includes('cbs') || hay.includes('ledger')) {
      rules.push('CBS Ledger Rule: Business, DBA & Executive scrutiny enforced even if score is low.');
    }
    if (hay.includes('encrypt') || hay.includes('hsm') || hay.includes('tls') || hay.includes('key')) {
      rules.push('Key Mgmt Rule: Security Architecture & HSM Dual-Custody review required.');
    }
    if (hay.includes('swift') || hay.includes('pci') || hay.includes('payment')) {
      rules.push('Payment / PCI Boundary Rule: Payment Security & SWIFT CSP specialist review required.');
    }
    return rules;
  }, [changeCategory, businessService, affectedSystem, regulatoryScope, title]);

  const freezeCheck = useMemo(
    () =>
      previewWindowFreezeCheck(
        plannedStart ? new Date(plannedStart).toISOString() : '',
        plannedEnd ? new Date(plannedEnd).toISOString() : '',
        apiChangeType
      ),
    [plannedStart, plannedEnd, apiChangeType]
  );

  const sodConflict =
    requester.trim().toLowerCase() !== '' &&
    requester.trim().toLowerCase() === implementer.trim().toLowerCase();

  if (!open) return null;

  const applyCatalogPreset = (tpl: StandardChangeTemplate) => {
    setChangeClass('STANDARD');
    setChangeCategory(tpl.category);
    setTitle(tpl.title);
    setDescription(`Standard Pre-Approved Catalog (${tpl.id}): ${tpl.title}`);
    setBusinessService(tpl.businessService);
    setAffectedSystem(tpl.affectedSystem);
    setAffectedAssets(tpl.affectedAssets);
    setMatrixFactors(tpl.riskMatrix);
    setImplementationPlan(tpl.implementationPlan);
    setRollbackPlan(tpl.rollbackPlan);
    setPostChangeValidation(tpl.postChangeValidation);
    setRegulatoryFlag(false);
    setRegulatoryScope('Pre-approved Standard Catalog control');
    setBackupVerified(true);
    setFormError('');
  };

  const addCmdbAsset = (asset: CmdbAsset) => {
    const tag = `${asset.name} (${asset.ip} · ${asset.environment})`;
    setAffectedAssets((prev) => {
      if (!prev.trim()) return tag;
      if (prev.includes(asset.name)) return prev;
      return `${prev}, ${tag}`;
    });
    if (!affectedSystem) setAffectedSystem(asset.name);
  };

  const handleSave = async () => {
    setFormError('');
    if (!title.trim() || !description.trim()) {
      setFormError('Section 1: Change Title and Technical Summary Description are mandatory.');
      return;
    }
    if (sodConflict) {
      setFormError('Segregation of Duties violation: Requester and Technical Implementer cannot be the same account.');
      return;
    }
    if (!affectedAssets.trim() || !businessImpact.trim()) {
      setFormError('Section 2: Affected Assets/CIs and Business Service Impact are mandatory.');
      return;
    }
    if (!plannedStart || !plannedEnd || new Date(plannedEnd) <= new Date(plannedStart)) {
      setFormError('Section 3: Valid Planned Start & End window is mandatory.');
      return;
    }
    if (!implementationPlan.trim() || !rollbackPlan.trim() || !backoutTriggerTime.trim()) {
      setFormError('Section 4: Step-by-step Implementation Plan, Rollback Plan & Backout Trigger are mandatory.');
      return;
    }
    if (!backupVerified) {
      setFormError('Section 4: Pre-Change Backup / Snapshot verification must be confirmed.');
      return;
    }
    if ((changeClass !== 'STANDARD' || computedMatrix.score >= 7) && !uatSignoffRef.trim()) {
      setFormError('Section 5: UAT & QA Sign-Off Reference is mandatory for Normal, High & Critical changes.');
      return;
    }
    if (!securityClearanceId.trim() || !postChangeValidation.trim()) {
      setFormError('Section 5: Security Clearance ID and Post-Change Validation Criteria are mandatory.');
      return;
    }
    if (computedMatrix.requiresDrStandby && !drStandbyConfirmed) {
      setFormError('Risk Matrix (14–16 pts Critical): Mandatory DR Standby Confirmation is required.');
      return;
    }

    await onSubmit({
      title: title.trim(),
      description: description.trim(),
      changeType: apiChangeType,
      changeCategory,
      priority: computedMatrix.level,
      businessService: businessService.trim(),
      affectedSystem: affectedSystem.trim(),
      affectedAssets: `${affectedAssets.trim()} [${environmentScope}]`,
      affectedAssetsList: [
        {
          assetId: 'CI-CUSTOM-01',
          assetName: affectedAssets.split(',')[0].trim() || affectedSystem,
          environment: environmentScope,
          ipHostname: '10.10.x.x',
          criticalityTier: computedMatrix.score >= 11 ? 'TIER-0' : 'TIER-1',
        },
      ],
      requester: requester.trim(),
      implementer: implementer.trim(),
      currentStateDesc: currentStateDesc.trim(),
      proposedStateDesc: proposedStateDesc.trim(),
      expectedDowntimeMinutes: Number(expectedDowntimeMinutes || 0),
      dependencies: dependencies.trim(),
      businessJustification: businessJustification.trim(),
      businessImpact: businessImpact.trim(),
      securityImpact: `Security Clearance ${securityClearanceId}; Regulatory=${regulatoryFlag ? 'YES' : 'NO'}`,
      regulatoryFlag,
      regulatoryScope: regulatoryFlag ? regulatoryScope.trim() : 'None',
      plannedStart: new Date(plannedStart).toISOString(),
      plannedEnd: new Date(plannedEnd).toISOString(),
      implementationPlan: implementationPlan.trim(),
      backupVerified,
      backupSnapshotRef: backupSnapshotRef.trim(),
      rollbackPlan: rollbackPlan.trim(),
      backoutTriggerTime: backoutTriggerTime.trim(),
      rollbackDuration: rollbackDuration.trim(),
      testPlan: testPlan.trim(),
      testEvidenceRef: uatSignoffRef.trim(),
      uatSignoffRef: uatSignoffRef.trim(),
      securityClearanceId: securityClearanceId.trim(),
      postChangeValidation: postChangeValidation.trim(),
      drStandbyConfirmed,
      riskMatrix: matrixFactors,
      riskScore: computedMatrix.score,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal rfc-blueprint-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>Banking Request for Change (RFC) — 5-Section Governance Form</h2>
            <p>
              ISO 27001, PCI-DSS &amp; Central Bank operational resilience compliant RFC with automated 4–16 point CAB Risk Matrix.
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close RFC form">
            <X size={18} />
          </button>
        </div>

        {standardCatalog.length > 0 && (
          <div className="rfc-catalog-strip">
            <div className="rfc-catalog-label">
              <Sparkles size={14} /> Pre-Approved Standard Change Catalog:
            </div>
            <div className="rfc-catalog-pills">
              {standardCatalog.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className="btn-inline"
                  onClick={() => applyCatalogPreset(tpl)}
                >
                  {tpl.id}: {tpl.category}
                </button>
              ))}
            </div>
          </div>
        )}

        {formError && (
          <div className="notice" style={{ marginBottom: 12 }}>
            <AlertTriangle size={16} />
            {formError}
          </div>
        )}

        <div className="rfc-blueprint-scroll">
          {/* SECTION 1: IDENTIFICATION */}
          <div className="rfc-section-card">
            <div className="rfc-section-title">
              <span>1. Identification &amp; Segregation of Duties</span>
              <span className="record-key tabular-nums">Auto-ID: CHG-2026-NEW</span>
            </div>
            <div className="form-grid">
              <label>
                Change Type *
                <select
                  value={changeClass}
                  onChange={(e) => setChangeClass(e.target.value as 'STANDARD' | 'NORMAL' | 'EXPEDITED' | 'EMERGENCY')}
                >
                  <option value="STANDARD">Standard (Pre-approved)</option>
                  <option value="NORMAL">Normal (CAB)</option>
                  <option value="EXPEDITED">Expedited (Accelerated Review — Controls Preserved)</option>
                  <option value="EMERGENCY">Emergency (ECAB)</option>
                </select>
              </label>
              <label>
                Banking Category *
                <select value={changeCategory} onChange={(e) => setChangeCategory(e.target.value)}>
                  {CHANGE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
              <label className="full">
                Change Title *
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Apply Oracle PSU 19.24 & TLS 1.3 cipher enforcement on Core Ledger RAC"
                />
              </label>
              <label className="full">
                Technical Summary / Description *
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Concise summary of exact action, target environment and expected outcome"
                />
              </label>
              <label>
                Current State Description
                <input value={currentStateDesc} onChange={(e) => setCurrentStateDesc(e.target.value)} />
              </label>
              <label>
                Proposed State Description
                <input value={proposedStateDesc} onChange={(e) => setProposedStateDesc(e.target.value)} />
              </label>
              <label>
                Expected Downtime (Minutes)
                <input
                  type="number"
                  min={0}
                  value={expectedDowntimeMinutes}
                  onChange={(e) => setExpectedDowntimeMinutes(Number(e.target.value) || 0)}
                />
              </label>
              <label>
                Upstream / Downstream Dependencies
                <input value={dependencies} onChange={(e) => setDependencies(e.target.value)} />
              </label>
              <label>
                Change Owner (Requester) *
                <input value={requester} onChange={(e) => setRequester(e.target.value)} />
              </label>
              <label>
                Technical Executor (Implementer — SoD Enforced) *
                <input value={implementer} onChange={(e) => setImplementer(e.target.value)} />
              </label>
            </div>
            {sodConflict && (
              <div className="notice" style={{ marginTop: 8 }}>
                <LockKeyhole size={15} />
                Segregation of Duties Conflict: Requester and Implementer must be distinct accounts.
              </div>
            )}
          </div>

          {/* SECTION 2: SCOPE, IMPACT & BANKING RISK MATRIX */}
          <div className="rfc-section-card">
            <div className="rfc-section-title">
              <span>2. Scope, Regulatory Flag &amp; Banking Risk Matrix (4–16 pts)</span>
              <span className={`risk-badge ${computedMatrix.level.toLowerCase()} tabular-nums`}>
                {computedMatrix.score} / 16 pts · {computedMatrix.level}
              </span>
            </div>

            <div className="form-grid">
              <label>
                Business Service *
                <input value={businessService} onChange={(e) => setBusinessService(e.target.value)} />
              </label>
              <label>
                Primary Target System &amp; Environment *
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    style={{ flex: 1 }}
                    value={affectedSystem}
                    onChange={(e) => setAffectedSystem(e.target.value)}
                  />
                  <select
                    style={{ width: 112 }}
                    value={environmentScope}
                    onChange={(e) => setEnvironmentScope(e.target.value as 'PROD' | 'DR' | 'PROD+DR')}
                  >
                    <option value="PROD">PROD</option>
                    <option value="DR">DR</option>
                    <option value="PROD+DR">PROD + DR</option>
                  </select>
                </div>
              </label>
              <label className="full">
                Affected CMDB Assets / CIs (IDs, IP/Hostnames) *
                <input
                  value={affectedAssets}
                  onChange={(e) => setAffectedAssets(e.target.value)}
                  placeholder="CBS-DB-PROD-01 (10.10.20.11), SWIFT-GW-01"
                />
                {cmdbAssets.length > 0 && (
                  <div className="cmdb-quick-chips">
                    {cmdbAssets.slice(0, 5).map((a) => (
                      <button
                        key={a.assetId}
                        type="button"
                        className="cmdb-chip-btn"
                        onClick={() => addCmdbAsset(a)}
                      >
                        + {a.name} ({a.criticality})
                      </button>
                    ))}
                  </div>
                )}
              </label>
              <label className="full">
                Business Service Impact (Channels affected, downtime or degraded mode) *
                <input
                  value={businessImpact}
                  onChange={(e) => setBusinessImpact(e.target.value)}
                />
              </label>
              <label>
                Regulatory / Compliance Flag (Ledger, PCI-DSS, SWIFT, PII) *
                <select
                  value={regulatoryFlag ? 'YES' : 'NO'}
                  onChange={(e) => setRegulatoryFlag(e.target.value === 'YES')}
                >
                  <option value="YES">Yes — Affects Ledger / PCI / SWIFT / PII</option>
                  <option value="NO">No — Internal / Non-regulated Scope</option>
                </select>
              </label>
              <label>
                Regulatory Scope / Business Justification *
                <input
                  value={regulatoryFlag ? regulatoryScope : businessJustification}
                  onChange={(e) =>
                    regulatoryFlag
                      ? setRegulatoryScope(e.target.value)
                      : setBusinessJustification(e.target.value)
                  }
                />
              </label>
            </div>

            <div className="risk-matrix-grid">
              {BANKING_RISK_MATRIX_ROWS.map((row) => (
                <div className="risk-matrix-row" key={row.key}>
                  <div className="risk-matrix-factor">{row.label}</div>
                  <div className="risk-matrix-options">
                    {row.options.map((opt) => {
                      const active = matrixFactors[row.key] === opt.pts;
                      return (
                        <button
                          key={opt.pts}
                          type="button"
                          className={`risk-matrix-cell ${active ? 'selected' : ''} tier-${opt.pts}`}
                          onClick={() =>
                            setMatrixFactors((prev) => ({ ...prev, [row.key]: opt.pts }))
                          }
                        >
                          <b>{opt.title}</b>
                          <span>{opt.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className={`routing-summary-banner level-${computedMatrix.level.toLowerCase()}`}>
              <div>
                <strong>{computedMatrix.routingTier}:</strong> {computedMatrix.routingSummary}
              </div>
              {mandatoryRules.length > 0 && (
                <div className="cat-meta-text" style={{ marginTop: 4, color: '#fcd34d' }}>
                  {mandatoryRules.join(' · ')}
                </div>
              )}
              <div className="routing-approvers-list">
                {computedMatrix.requiredApprovers.map((ap) => (
                  <span key={ap} className="routing-approver-tag">
                    {ap}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* SECTION 3: SCHEDULE & FREEZE CHECK */}
          <div className="rfc-section-card">
            <div className="rfc-section-title">
              <span>3. Schedule &amp; Automated Freeze Window Check</span>
              <span className={`status-pill ${freezeCheck.clear ? 'completed' : 'failed'}`}>
                {freezeCheck.code}
              </span>
            </div>
            <div className="form-grid">
              <label>
                Planned Start (UTC) *
                <input
                  type="datetime-local"
                  value={plannedStart}
                  onChange={(e) => setPlannedStart(e.target.value)}
                />
              </label>
              <label>
                Planned End (UTC) *
                <input
                  type="datetime-local"
                  value={plannedEnd}
                  onChange={(e) => setPlannedEnd(e.target.value)}
                />
              </label>
            </div>
            <div className={`freeze-check-banner ${freezeCheck.clear ? 'ok' : 'blocked'}`}>
              {freezeCheck.clear ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              <span>{freezeCheck.message}</span>
            </div>
          </div>

          {/* SECTION 4: TECHNICAL PLAN & BACKOUT */}
          <div className="rfc-section-card">
            <div className="rfc-section-title">
              <span>4. Technical Implementation, Backup &amp; Backout Plan</span>
            </div>
            <div className="form-grid">
              <label className="full">
                Step-by-Step Implementation Runbook (with commands &amp; time estimates) *
                <textarea
                  rows={3}
                  value={implementationPlan}
                  onChange={(e) => setImplementationPlan(e.target.value)}
                  placeholder="1. Take RMAN/ZFS snapshot (10m). 2. Drain node 1 & apply config (20m). 3. Run verification & rejoin (15m)."
                />
              </label>
              <label>
                Pre-Change Backup / Snapshot Verification *
                <div className="checkbox-inline-card">
                  <input
                    type="checkbox"
                    checked={backupVerified}
                    onChange={(e) => setBackupVerified(e.target.checked)}
                  />
                  <span>DB backup / VM snapshot / config export verified</span>
                </div>
              </label>
              <label>
                Backup / Snapshot Reference ID *
                <input
                  value={backupSnapshotRef}
                  onChange={(e) => setBackupSnapshotRef(e.target.value)}
                />
              </label>
              <label className="full">
                Rollback / Backout Plan (Exact steps to revert) *
                <textarea
                  rows={2}
                  value={rollbackPlan}
                  onChange={(e) => setRollbackPlan(e.target.value)}
                  placeholder="Exact restoration commands and verification sequence if cutover fails"
                />
              </label>
              <label>
                Backout Trigger Point (Time / Error Threshold) *
                <input
                  value={backoutTriggerTime}
                  onChange={(e) => setBackoutTriggerTime(e.target.value)}
                />
              </label>
              <label>
                Estimated Rollback Duration *
                <input
                  value={rollbackDuration}
                  onChange={(e) => setRollbackDuration(e.target.value)}
                />
              </label>
            </div>
          </div>

          {/* SECTION 5: VERIFICATION & EVIDENCE */}
          <div className="rfc-section-card">
            <div className="rfc-section-title">
              <span>5. Verification, Security Clearance &amp; DR Standby</span>
            </div>
            <div className="form-grid">
              <label>
                UAT &amp; QA Sign-Off Reference ({changeClass === 'STANDARD' ? 'Optional' : 'Mandatory'})
                <input value={uatSignoffRef} onChange={(e) => setUatSignoffRef(e.target.value)} />
              </label>
              <label>
                Security Clearance / SAST-DAST Sign-Off ID *
                <input
                  value={securityClearanceId}
                  onChange={(e) => setSecurityClearanceId(e.target.value)}
                />
              </label>
              <label className="full">
                UAT Test Plan Summary *
                <input value={testPlan} onChange={(e) => setTestPlan(e.target.value)} />
              </label>
              <label className="full">
                Post-Change Validation Criteria (Health, Reconciliation, Synthetic Txns, SIEM Logs) *
                <textarea
                  rows={2}
                  value={postChangeValidation}
                  onChange={(e) => setPostChangeValidation(e.target.value)}
                />
              </label>
              {computedMatrix.requiresDrStandby && (
                <label className="full">
                  Mandatory DR Standby Confirmation (Required for 14–16 pt Critical Risk) *
                  <div className="checkbox-inline-card critical">
                    <input
                      type="checkbox"
                      checked={drStandbyConfirmed}
                      onChange={(e) => setDrStandbyConfirmed(e.target.checked)}
                    />
                    <span>
                      DR replication lag &lt; 1s verified and DR failover team placed on live standby during window
                    </span>
                  </div>
                </label>
              )}
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={busy || sodConflict}
            onClick={handleSave}
          >
            <Plus size={15} /> Register Full Banking RFC ({computedMatrix.score}/16 pts)
          </button>
        </div>
      </div>
    </div>
  );
}

export function CabMeetingAgendaPanel({
  agenda,
  busy,
  onSelectChange,
  onVoteChange,
}: {
  agenda: CabAgendaPack | undefined;
  busy: boolean;
  onSelectChange: (id: string) => void;
  onVoteChange: (
    id: string,
    stage: string,
    decision: 'APPROVE' | 'APPROVE_CONDITIONAL' | 'DEFER' | 'REJECT',
    comments: string
  ) => Promise<void>;
}) {
  const [voteNoteById, setVoteNoteById] = useState<Record<string, string>>({});
  const [showSchemaRef, setShowSchemaRef] = useState(false);

  if (!agenda) {
    return (
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Weekly CAB &amp; ECAB Governance Agenda</h3>
            <p>Loading live weekly CAB agenda pack...</p>
          </div>
        </div>
      </section>
    );
  }

  const s1 = agenda.sections[0];
  const s2 = agenda.sections[1];
  const s3 = agenda.sections[2];
  const s4 = agenda.sections[3];
  const s5 = agenda.sections[4];

  const exportAgendaPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(15);
    doc.text('BITSCOM Weekly CAB / ECAB Governance Pack', 14, 18);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date(agenda.generatedAt).toLocaleString()} · 60-Minute Standard Agenda`, 14, 25);
    let y = 34;
    doc.setFontSize(11);
    doc.text(`1. Review of Previous Week (${s1.durationMinutes} mins): ${s1.summary.totalExecuted} executed · ${s1.summary.successful} success · ${s1.summary.failed} failed · ${s1.summary.rolledBack} rolled back`, 14, y);
    y += 8;
    doc.text(`2. Emergency Changes (ECAB) (${s2.durationMinutes} mins): ${s2.items.length} ECAB RFC(s)`, 14, y);
    y += 6;
    for (const item of s2.items.slice(0, 4)) {
      doc.setFontSize(9);
      doc.text(`  - ${item.changeKey}: ${item.title.slice(0, 65)} [PIR: ${item.pirCompleted ? 'Complete' : 'Pending'}]`, 16, y);
      y += 5;
    }
    y += 3;
    doc.setFontSize(11);
    doc.text(`3. High & Critical Risk Walkthroughs (${s3.durationMinutes} mins): ${s3.items.length} RFC(s)`, 14, y);
    y += 6;
    for (const item of s3.items.slice(0, 6)) {
      doc.setFontSize(9);
      doc.text(`  - ${item.changeKey} (${item.riskScore ?? '-'}/16 ${item.riskLevel}): ${item.title.slice(0, 58)}`, 16, y);
      y += 5;
    }
    y += 3;
    doc.setFontSize(11);
    doc.text(`4. Schedule Conflict & Freeze Check (${s4.durationMinutes} mins): ${s4.items.length} window checks`, 14, y);
    y += 6;
    for (const item of s4.items.slice(0, 6)) {
      doc.setFontSize(9);
      doc.text(`  - ${item.changeKey}: ${item.freezeStatus} — ${item.conflictMessage.slice(0, 60)}`, 16, y);
      y += 5;
    }
    y += 3;
    doc.setFontSize(11);
    doc.text(`5. CAB Vote & Sign-Off (${s5.durationMinutes} mins): ${s5.items.length} pending decision(s)`, 14, y);
    doc.save(`bitscom-cab-agenda-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="cat-stack">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Users size={16} /> Standard Weekly CAB &amp; ECAB Governance Agenda (60 mins)
            </h3>
            <p>
              End-to-end banking workflow states, previous week retrospective, ECAB audit, Tier-1 walkthroughs, freeze checks &amp; live CAB vote.
            </p>
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowSchemaRef((v) => !v)}
            >
              <Database size={14} /> {showSchemaRef ? 'Hide' : 'Show'} Matrix &amp; DB Schema
            </button>
            <button type="button" className="btn-primary" onClick={exportAgendaPdf}>
              <FileDown size={14} /> Export CAB Pack PDF
            </button>
          </div>
        </div>

        <div className="eight-state-strip">
          {EIGHT_STATE_BANKING_FLOW.map((st) => (
            <div className="eight-state-pill" key={st.key}>
              <span>{st.label}</span>
            </div>
          ))}
        </div>

        {showSchemaRef && (
          <div className="schema-ref-grid">
            <div className="schema-ref-card">
              <h4>
                <ShieldAlert size={15} /> Banking Risk &amp; Approval Routing Matrix (4–16 pts)
              </h4>
              <ul className="schema-ref-list">
                <li><b>4–6 pts (Low):</b> Auto-routed if Standard; else Team Lead + Change Manager.</li>
                <li><b>7–10 pts (Medium):</b> Technical Lead + InfoSec Reviewer + CAB Approval.</li>
                <li><b>11–13 pts (High):</b> Full CAB Review + InfoSec Lead + Infra/App Head + Business Owner.</li>
                <li><b>14–16 pts (Critical):</b> Full CAB + CISO + CIO/Head of IT + Mandatory DR Standby.</li>
              </ul>
            </div>
            <div className="schema-ref-card">
              <h4>
                <Database size={15} /> PostgreSQL Blueprint Tables (V002__change_cab_blueprint.sql)
              </h4>
              <ul className="schema-ref-list">
                <li><b>change_requests:</b> change_id, title, type, category, risk_score, risk_level, regulatory_flag, freeze_checked, backout_trigger_time, dr_standby_confirmed.</li>
                <li><b>change_affected_assets:</b> change_id (FK), asset_id, asset_name, environment, ip_hostname, criticality_tier.</li>
                <li><b>change_approvals:</b> change_id (FK), approver_id, role, stage, decision (Approved/Conditional/Deferred/Rejected), conditions.</li>
                <li><b>change_evidence_attachments:</b> change_id (FK), evidence_type, file_name, file_hash_sha256.</li>
                <li><b>change_pir:</b> change_id (FK), outcome, window compliance, reconciliation, root_cause_summary, signoffs.</li>
              </ul>
            </div>
          </div>
        )}
      </section>

      <div className="admin-grid">
        {/* 1. Review of Previous Week's Changes */}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Clock size={16} /> 1. {s1.title} ({s1.durationMinutes} mins)
              </h3>
              <p>Total executed vs successful vs rolled back, unauthorized changes &amp; incident links</p>
            </div>
          </div>
          <div className="cab-mini-kpi-row">
            <div className="cab-mini-kpi">
              <small>Executed</small>
              <b className="tabular-nums">{s1.summary.totalExecuted}</b>
            </div>
            <div className="cab-mini-kpi ok">
              <small>Successful</small>
              <b className="tabular-nums">{s1.summary.successful}</b>
            </div>
            <div className="cab-mini-kpi warn">
              <small>Failed / Rolled Back</small>
              <b className="tabular-nums">{s1.summary.failed + s1.summary.rolledBack}</b>
            </div>
            <div className="cab-mini-kpi ok">
              <small>Unauthorized</small>
              <b className="tabular-nums">{s1.summary.unauthorizedCount}</b>
            </div>
          </div>
          <div className="compact-list">
            {s1.items.map((item) => (
              <button
                type="button"
                key={item.id}
                className="compact-row"
                onClick={() => onSelectChange(item.id)}
              >
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key tabular-nums">{item.changeKey}</span>
                    <b>{item.title}</b>
                  </div>
                  <div className="cat-meta-text tabular-nums">
                    Downtime: {item.downtimeMinutes}m · PIR: {item.pirCompleted ? 'Complete' : 'Required'}
                    {item.incidentRef ? ` · Incident ${item.incidentRef}` : ''}
                  </div>
                </div>
                <span className={`status-pill ${item.status.toLowerCase()}`}>{item.status}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 2. Emergency Changes (ECAB) */}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <ShieldAlert size={16} /> 2. {s2.title} ({s2.durationMinutes} mins)
              </h3>
              <p>Post-facto validation of emergency actions &amp; retrospective PIR completion</p>
            </div>
          </div>
          <div className="compact-list">
            {s2.items.length ? (
              s2.items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="compact-row"
                  onClick={() => onSelectChange(item.id)}
                >
                  <div className="compact-main">
                    <div className="compact-title-line">
                      <span className="record-key tabular-nums">{item.changeKey}</span>
                      <b>{item.title}</b>
                    </div>
                    <div className="cat-meta-text">
                      Requester: {item.requester} · Implementer: {item.implementer || '—'} ·{' '}
                      {item.pirCompleted ? 'Retrospective PIR Verified' : 'PIR Pending ECAB Sign-Off'}
                    </div>
                  </div>
                  <span className={`status-pill ${item.pirCompleted ? 'completed' : 'verifying'}`}>
                    {item.pirCompleted ? 'PIR Verified' : 'PIR Due'}
                  </span>
                </button>
              ))
            ) : (
              <div className="empty">No emergency ECAB changes in this cycle.</div>
            )}
          </div>
        </section>
      </div>

      <div className="admin-grid">
        {/* 3. High & Critical Risk Walkthroughs */}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Layers size={16} /> 3. {s3.title} ({s3.durationMinutes} mins)
              </h3>
              <p>Tier-1 &amp; 11–16 pt RFCs: UAT evidence, Security clearance, DR standby &amp; rollback readiness</p>
            </div>
          </div>
          <div className="compact-list">
            {s3.items.length ? (
              s3.items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="compact-row"
                  onClick={() => onSelectChange(item.id)}
                >
                  <div className="compact-main">
                    <div className="compact-title-line">
                      <span className="record-key tabular-nums">{item.changeKey}</span>
                      <b>{item.title}</b>
                    </div>
                    <div className="cat-meta-text tabular-nums">
                      Score: {item.riskScore ?? '-'}/16 ({item.riskLevel}) · UAT: {item.uatSignoffRef} · Sec: {item.securityClearanceId} · DR Standby: {item.drStandbyConfirmed ? 'Confirmed' : 'Pending'}
                    </div>
                  </div>
                  <span className={`risk-badge ${item.riskLevel.toLowerCase()} tabular-nums`}>
                    {item.riskScore ?? '-'} pts
                  </span>
                </button>
              ))
            ) : (
              <div className="empty">No High/Critical walkthroughs queued.</div>
            )}
          </div>
        </section>

        {/* 4. Schedule Conflict & Freeze Check */}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <CalendarClock size={16} /> 4. {s4.title} ({s4.durationMinutes} mins)
              </h3>
              <p>Live check against EOD settlement, payroll peak, year-end &amp; overlapping CIs</p>
            </div>
          </div>
          <div className="compact-list">
            {s4.items.map((item) => (
              <button
                type="button"
                key={item.id}
                className="compact-row"
                onClick={() => onSelectChange(item.id)}
              >
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key tabular-nums">{item.changeKey}</span>
                    <b>{item.title}</b>
                  </div>
                  <div className="cat-meta-text tabular-nums">
                    {item.affectedSystem || '—'} ·{' '}
                    {item.plannedStart ? new Date(item.plannedStart).toLocaleString() : 'Unscheduled'} ·{' '}
                    {item.conflictMessage}
                  </div>
                </div>
                <span className={`status-pill ${item.freezeStatus === 'CLEAR' ? 'completed' : 'open'}`}>
                  {item.freezeStatus}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* 5. CAB Vote & Sign-Off */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <ClipboardCheck size={16} /> 5. {s5.title} ({s5.durationMinutes} mins)
            </h3>
            <p>
              Record formal CAB decision: Approved, Approved with Conditions, Deferred, or Rejected (immutable timestamp &amp; SoD enforced).
            </p>
          </div>
        </div>

        <div className="cab-vote-list">
          {s5.items.length ? (
            s5.items.map((chg) => {
              const note = voteNoteById[chg.id] || '';
              const nextStage = chg.nextStage || 'CAB';
              return (
                <div className="cab-vote-card" key={chg.id}>
                  <div className="cab-vote-head">
                    <div>
                      <div className="compact-title-line">
                        <span className="record-key tabular-nums">{chg.changeKey}</span>
                        <b
                          style={{ cursor: 'pointer', textDecoration: 'underline' }}
                          onClick={() => onSelectChange(chg.id)}
                        >
                          {chg.title}
                        </b>
                      </div>
                      <div className="cat-meta-text tabular-nums">
                        Stage: <b>{nextStage}</b> · Risk: <b>{chg.riskScore ?? '—'}/16 ({chg.riskLevel || chg.priority})</b> ·
                        CAB Quorum: <b>{chg.cabVotesCount ?? 0}/{chg.cabQuorumRequired ?? 1}</b> ·
                        Requester: {chg.requester}
                      </div>
                    </div>
                    <span className={`status-pill ${chg.status.toLowerCase()}`}>{chg.status}</span>
                  </div>

                  <div className="cab-vote-controls">
                    <input
                      type="text"
                      value={note}
                      onChange={(e) =>
                        setVoteNoteById((prev) => ({ ...prev, [chg.id]: e.target.value }))
                      }
                      placeholder="CAB vote rationale, conditions (e.g. 'DR standby must confirm T-30m'), or deferral reason..."
                    />
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={busy}
                        onClick={() =>
                          onVoteChange(
                            chg.id,
                            nextStage,
                            'APPROVE',
                            note.trim() || `Approved during CAB session (${nextStage})`
                          )
                        }
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn-inline primary"
                        disabled={busy}
                        onClick={() =>
                          onVoteChange(
                            chg.id,
                            nextStage,
                            'APPROVE_CONDITIONAL',
                            note.trim() || 'Approved subject to DR standby & pre-cutover verification'
                          )
                        }
                      >
                        Approve w/ Conditions
                      </button>
                      <button
                        type="button"
                        className="btn-inline"
                        disabled={busy}
                        onClick={() =>
                          onVoteChange(
                            chg.id,
                            nextStage,
                            'DEFER',
                            note.trim() || 'Deferred to next CAB cycle pending UAT/security sign-off'
                          )
                        }
                      >
                        Defer
                      </button>
                      <button
                        type="button"
                        className="btn-inline danger"
                        disabled={busy}
                        onClick={() =>
                          onVoteChange(
                            chg.id,
                            nextStage,
                            'REJECT',
                            note.trim() || 'Rejected by CAB governance review'
                          )
                        }
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="empty">All active CAB items have completed voting.</div>
          )}
        </div>
      </section>
    </div>
  );
}

const DEFAULT_GO_NO_GO_ITEMS = [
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

export function GoNoGoReadinessPanel({
  change,
  busy,
  onSaveReadiness,
}: {
  change: CabChangeItem;
  busy: boolean;
  onSaveReadiness: (data: {
    decision: 'GO' | 'NO_GO' | 'DEFERRED';
    checklist: Record<string, boolean>;
    notes?: string;
  }) => Promise<void>;
}) {
  const [checklist, setChecklist] = useState<Record<string, boolean>>(
    () => change.goNoGoChecklist || {}
  );
  const [notes, setNotes] = useState('');

  if (!['APPROVED', 'SCHEDULED', 'READINESS_REVIEW', 'READY_FOR_IMPL'].includes(change.status)) {
    return null;
  }

  const completedCount = DEFAULT_GO_NO_GO_ITEMS.filter((item) => Boolean(checklist[item.id])).length;
  const allComplete = completedCount === DEFAULT_GO_NO_GO_ITEMS.length;

  return (
    <div className="pir-blueprint-panel">
      <div className="pir-blueprint-head">
        <div>
          <h4>
            <ShieldCheck size={16} /> Phase 9 — Mandatory Go / No-Go Readiness Gate
          </h4>
          <p className="tabular-nums">
            <b>{completedCount} of 12 completed</b> —{' '}
            {allComplete
              ? 'Readiness verified (Go decision eligible)'
              : 'Readiness incomplete — any failed mandatory condition requires No-Go'}
          </p>
        </div>
        <span className={`status-pill ${change.goNoGoStatus === 'GO' ? 'completed' : 'open'}`}>
          {change.goNoGoStatus || 'PENDING'}
        </span>
      </div>

      <div className="gonogo-grid">
        {DEFAULT_GO_NO_GO_ITEMS.map((item) => (
          <label className="checkbox-inline-card" key={item.id}>
            <input
              type="checkbox"
              checked={Boolean(checklist[item.id])}
              onChange={(e) =>
                setChecklist((prev) => ({ ...prev, [item.id]: e.target.checked }))
              }
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>

      <div className="form-grid" style={{ marginTop: 10 }}>
        <label className="full">
          Readiness Gate Notes
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional cutover readiness note or blocker explanation..."
          />
        </label>
      </div>

      <div className="modal-actions" style={{ marginTop: 10 }}>
        <button
          type="button"
          className="btn-inline"
          onClick={() =>
            setChecklist(
              Object.fromEntries(DEFAULT_GO_NO_GO_ITEMS.map((item) => [item.id, true]))
            )
          }
        >
          Verify All 12 Checks
        </button>
        <button
          type="button"
          className="btn-inline danger"
          disabled={busy}
          onClick={() => onSaveReadiness({ decision: 'NO_GO', checklist, notes })}
        >
          Record No-Go (Defer)
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={busy || !allComplete}
          onClick={() => onSaveReadiness({ decision: 'GO', checklist, notes })}
        >
          <CheckCircle2 size={14} /> Record GO ({completedCount}/12)
        </button>
      </div>
    </div>
  );
}

const VERIFICATION_AREA_LABELS = [
  { key: 'application', label: 'Application Health' },
  { key: 'infrastructure', label: 'Infrastructure / VM' },
  { key: 'database', label: 'Database Cluster' },
  { key: 'network', label: 'Network & Firewall' },
  { key: 'security', label: 'Security Controls' },
  { key: 'api', label: 'API Integrations' },
  { key: 'banking', label: 'Banking / GL Reconciliation' },
  { key: 'dr', label: 'DR Replication' },
  { key: 'performance', label: 'Latency / Throughput' },
  { key: 'monitoring', label: 'FortiSIEM / Zabbix' },
];

export function ChangeImpactDiagramAndVerifyPanel({
  change,
  busy,
  onIndependentVerify,
}: {
  change: CabChangeItem;
  busy: boolean;
  onIndependentVerify: (data: {
    outcome: 'PASSED' | 'PASSED_WITH_ISSUES' | 'FAILED' | 'ROLLBACK_REQUIRED';
    areas: Record<string, boolean>;
    notes: string;
    reconciliationRef: string;
  }) => Promise<void>;
}) {
  const [areas, setAreas] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(VERIFICATION_AREA_LABELS.map((a) => [a.key, true]))
  );
  const [reconRef, setReconRef] = useState('GL-RECON-2026-PASS');
  const [verifyNotes, setVerifyNotes] = useState('');

  return (
    <>
      <div className="impact-chain-strip" aria-label="CMDB Change Impact Relationship Diagram">
        <div className="impact-chain-node">
          <small>Proposed Change</small>
          <b>{change.changeKey}</b>
        </div>
        <ArrowRight size={14} className="cat-meta-text" />
        <div className="impact-chain-node">
          <small>Application / Tier</small>
          <b>{change.affectedSystem || change.changeCategory || 'CBS App'}</b>
        </div>
        <ArrowRight size={14} className="cat-meta-text" />
        <div className="impact-chain-node">
          <small>Database &amp; CIs</small>
          <b>{change.affectedAssets || 'Mapped CMDB CIs'}</b>
        </div>
        <ArrowRight size={14} className="cat-meta-text" />
        <div className="impact-chain-node">
          <small>Business Services</small>
          <b>{change.businessService || 'Banking Channels'}</b>
        </div>
        <ArrowRight size={14} className="cat-meta-text" />
        <div className="impact-chain-node">
          <small>Overall Impact</small>
          <b>{change.riskLevel || change.priority} · {change.expectedDowntimeMinutes ?? change.downtimeMinutes ?? 0}m</b>
        </div>
      </div>

      {['VERIFYING', 'IMPLEMENTING'].includes(change.status) && (
        <div className="pir-blueprint-panel">
          <div className="pir-blueprint-head">
            <div>
              <h4>
                <ShieldCheck size={16} /> Phase 11 — Independent Validator Verification (10 Banking Areas)
              </h4>
              <p>
                SoD enforced: Independent Validator must be distinct from Requester ({change.requester}) and Implementer ({change.implementer || 'Unassigned'}).
              </p>
            </div>
            {change.validationResult && (
              <span className={`status-pill ${change.validationResult === 'PASSED' ? 'completed' : 'open'}`}>
                {change.validationResult} {change.validatorId ? `· ${change.validatorId}` : ''}
              </span>
            )}
          </div>

          <div className="gonogo-grid">
            {VERIFICATION_AREA_LABELS.map((area) => (
              <label className="checkbox-inline-card" key={area.key}>
                <input
                  type="checkbox"
                  checked={Boolean(areas[area.key])}
                  onChange={(e) =>
                    setAreas((prev) => ({ ...prev, [area.key]: e.target.checked }))
                  }
                />
                <span>{area.label}</span>
              </label>
            ))}
          </div>

          <div className="form-grid" style={{ marginTop: 10 }}>
            <label>
              GL / Transaction Reconciliation Reference
              <input value={reconRef} onChange={(e) => setReconRef(e.target.value)} />
            </label>
            <label>
              Independent Validator Observations
              <input
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                placeholder="Confirm zero SIEM anomalies, healthy p99 latency & GL match..."
              />
            </label>
          </div>

          <div className="modal-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn-inline danger"
              disabled={busy}
              onClick={() =>
                onIndependentVerify({
                  outcome: 'ROLLBACK_REQUIRED',
                  areas,
                  notes: verifyNotes.trim() || 'Independent validation failed — rollback required.',
                  reconciliationRef: reconRef.trim(),
                })
              }
            >
              Rollback Required
            </button>
            <button
              type="button"
              className="btn-inline"
              disabled={busy}
              onClick={() =>
                onIndependentVerify({
                  outcome: 'PASSED_WITH_ISSUES',
                  areas,
                  notes: verifyNotes.trim() || 'Passed with minor non-blocking monitoring follow-up.',
                  reconciliationRef: reconRef.trim(),
                })
              }
            >
              Passed with Issues
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() =>
                onIndependentVerify({
                  outcome: 'PASSED',
                  areas,
                  notes: verifyNotes.trim() || 'All 10 banking, security, DR & GL checks verified green.',
                  reconciliationRef: reconRef.trim(),
                })
              }
            >
              <CheckCircle2 size={14} /> Record Independent Pass
            </button>
          </div>
        </div>
      )}
    </>
  );
}

const TEN_PIR_QUESTIONS = [
  { key: 'qSuccess', label: 'Was implementation successful?' },
  { key: 'qScopeMaintained', label: 'Was the approved scope maintained?' },
  { key: 'qWindowRespected', label: 'Was the approved window respected?' },
  { key: 'qDowntimeWithinExp', label: 'Was downtime within expectations?' },
  { key: 'qValidationPassed', label: 'Did all validation tests pass?' },
  { key: 'qNoIncident', label: 'No change-induced incident occurred?' },
  { key: 'qNoRollback', label: 'Completed without rollback?' },
  { key: 'qSecurityMaintained', label: 'Were security controls maintained?' },
  { key: 'qRecordsUpdated', label: 'Were CMDB & runbook records updated?' },
  { key: 'qNoCorrectiveAction', label: 'Closed without pending corrective actions?' },
];

export function ChangePirFormPanel({
  change,
  busy,
  onSavePir,
}: {
  change: CabChangeItem;
  busy: boolean;
  onSavePir: (pir: ChangePirRecord & { closeIfVerifying?: boolean }) => Promise<void>;
}) {
  const existing = change.pir;
  const [outcome, setOutcome] = useState<ChangePirRecord['outcome']>(
    existing?.outcome ||
      (change.status === 'ROLLED_BACK'
        ? 'ROLLED_BACK'
        : change.status === 'FAILED'
        ? 'FAILED'
        : 'COMPLETED_AS_PLANNED')
  );
  const [startedOnTime, setStartedOnTime] = useState(existing?.startedOnTime ?? true);
  const [endedWithinWindow, setEndedWithinWindow] = useState(existing?.endedWithinWindow ?? true);
  const [appHealthPassed, setAppHealthPassed] = useState(existing?.appHealthPassed ?? true);
  const [coreReconciliation, setCoreReconciliation] = useState<'YES' | 'NO' | 'NA'>(
    existing?.coreReconciliation || 'YES'
  );
  const [siemLogsNormal, setSiemLogsNormal] = useState(existing?.siemLogsNormal ?? true);
  const [cmdbUpdated, setCmdbUpdated] = useState(existing?.cmdbUpdated ?? true);
  const [assessmentAnswers, setAssessmentAnswers] = useState<Record<string, boolean>>(() =>
    existing?.assessmentAnswers && Object.keys(existing.assessmentAnswers).length > 0
      ? existing.assessmentAnswers
      : Object.fromEntries(TEN_PIR_QUESTIONS.map((q) => [q.key, true]))
  );
  const [rootCauseSummary, setRootCauseSummary] = useState(
    existing?.rootCauseSummary || change.retrospectiveFindings || ''
  );
  const [correctiveActions, setCorrectiveActions] = useState(existing?.correctiveActions || '');
  const [incidentId, setIncidentId] = useState(
    existing?.incidentId || change.linkedFailureIncident || ''
  );
  const [changeManagerSignoff, setChangeManagerSignoff] = useState(
    existing?.signOffs?.changeManager || 'change-mgr@bank.local'
  );
  const [infoSecSignoff, setInfoSecSignoff] = useState(
    existing?.signOffs?.infoSecRep || 'sec-officer@bank.local'
  );
  const [systemOwnerSignoff, setSystemOwnerSignoff] = useState(
    existing?.signOffs?.systemOwner || 'system-owner@bank.local'
  );
  const [pirError, setPirError] = useState('');

  if (!['VERIFYING', 'FAILED', 'ROLLED_BACK', 'COMPLETED'].includes(change.status)) {
    return null;
  }

  const requiresRca =
    change.changeType === 'EMERGENCY' ||
    Number(change.riskScore || 0) >= 11 ||
    outcome === 'ROLLED_BACK' ||
    outcome === 'FAILED';

  const handleSubmit = async (closeIfVerifying: boolean) => {
    setPirError('');
    if (requiresRca && !rootCauseSummary.trim()) {
      setPirError('Root Cause / Retrospective Summary is mandatory for Emergency, High/Critical, Failed, or Rolled-Back changes.');
      return;
    }
    await onSavePir({
      outcome,
      startedOnTime,
      endedWithinWindow,
      appHealthPassed,
      coreReconciliation,
      siemLogsNormal,
      assessmentAnswers,
      cmdbUpdated,
      rootCauseSummary: rootCauseSummary.trim() || 'Executed cleanly as planned with zero anomalies.',
      correctiveActions: correctiveActions.trim() || 'None required.',
      incidentId: incidentId.trim(),
      signOffs: {
        changeManager: changeManagerSignoff.trim(),
        infoSecRep: infoSecSignoff.trim(),
        systemOwner: systemOwnerSignoff.trim(),
      },
      closeIfVerifying,
    });
  };

  const exportPirPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(15);
    doc.text(`Post-Implementation Review (PIR) — ${change.changeKey}`, 14, 18);
    doc.setFontSize(10);
    doc.text(`Title: ${change.title}`, 14, 26);
    doc.text(`Outcome: ${outcome} · Risk Score: ${change.riskScore ?? '—'}/16 · CMDB Updated: ${cmdbUpdated ? 'Yes' : 'No'}`, 14, 33);
    doc.text(
      `Window Compliance: Started On Time=${startedOnTime ? 'Yes' : 'No'} | Ended Within Window=${endedWithinWindow ? 'Yes' : 'No'}`,
      14,
      40
    );
    doc.text(
      `Verification: App/API Health=${appHealthPassed ? 'PASS' : 'FAIL'} | Core Recon=${coreReconciliation} | SIEM Logs=${siemLogsNormal ? 'Normal' : 'Alert'}`,
      14,
      47
    );
    doc.text(`Incident Ref: ${incidentId || 'None'}`, 14, 54);
    doc.text(`Root Cause / Summary: ${(rootCauseSummary || 'Executed as planned').slice(0, 90)}`, 14, 62);
    doc.text(`Corrective Actions: ${(correctiveActions || 'None').slice(0, 90)}`, 14, 70);
    doc.text(
      `Sign-Offs: Change Mgr=${changeManagerSignoff} | InfoSec=${infoSecSignoff} | Owner=${systemOwnerSignoff}`,
      14,
      80
    );
    doc.save(`bitscom-pir-${change.changeKey}.pdf`);
  };

  return (
    <div className="pir-blueprint-panel">
      <div className="pir-blueprint-head">
        <div>
          <h4>
            <FileCheck2 size={16} /> Phase 13 — Post-Implementation Review (PIR) &amp; 10-Question Assessment — {change.changeKey}
          </h4>
          <p>
            Mandatory for Emergency (ECAB), High/Critical Risk (11–16 pts), Failed, and Rolled-Back changes.
          </p>
        </div>
        <button type="button" className="btn-inline" onClick={exportPirPdf}>
          <FileDown size={13} /> Export PIR PDF
        </button>
      </div>

      {pirError && (
        <div className="notice" style={{ marginBottom: 10 }}>
          <AlertTriangle size={15} />
          {pirError}
        </div>
      )}

      <div className="form-grid">
        <label>
          Execution Outcome *
          <select
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as ChangePirRecord['outcome'])}
          >
            <option value="COMPLETED_AS_PLANNED">Completed as Planned</option>
            <option value="COMPLETED_WITH_DEVIATION">Completed with Minor Deviation</option>
            <option value="ROLLED_BACK">Rolled Back</option>
            <option value="FAILED">Failed</option>
          </select>
        </label>
        <label>
          Core Banking / Ledger Reconciliation Verified
          <select
            value={coreReconciliation}
            onChange={(e) => setCoreReconciliation(e.target.value as 'YES' | 'NO' | 'NA')}
          >
            <option value="YES">Yes — Reconciled &amp; Balanced</option>
            <option value="NO">No — Discrepancy Logged</option>
            <option value="NA">N/A — Non-Ledger Scope</option>
          </select>
        </label>
      </div>

      <div className="pir-checks-grid">
        <label className="checkbox-inline-card">
          <input
            type="checkbox"
            checked={startedOnTime}
            onChange={(e) => setStartedOnTime(e.target.checked)}
          />
          <span>Window: Started on time</span>
        </label>
        <label className="checkbox-inline-card">
          <input
            type="checkbox"
            checked={endedWithinWindow}
            onChange={(e) => setEndedWithinWindow(e.target.checked)}
          />
          <span>Window: Ended within approved window</span>
        </label>
        <label className="checkbox-inline-card">
          <input
            type="checkbox"
            checked={appHealthPassed}
            onChange={(e) => setAppHealthPassed(e.target.checked)}
          />
          <span>App &amp; API health checks passed</span>
        </label>
        <label className="checkbox-inline-card">
          <input
            type="checkbox"
            checked={siemLogsNormal}
            onChange={(e) => setSiemLogsNormal(e.target.checked)}
          />
          <span>Security logs &amp; SIEM alerts normal</span>
        </label>
        <label className="checkbox-inline-card">
          <input
            type="checkbox"
            checked={cmdbUpdated}
            onChange={(e) => setCmdbUpdated(e.target.checked)}
          />
          <span>CMDB &amp; configuration documentation updated</span>
        </label>
      </div>

      <div className="gonogo-grid">
        {TEN_PIR_QUESTIONS.map((q) => (
          <label className="checkbox-inline-card" key={q.key}>
            <input
              type="checkbox"
              checked={Boolean(assessmentAnswers[q.key])}
              onChange={(e) =>
                setAssessmentAnswers((prev) => ({ ...prev, [q.key]: e.target.checked }))
              }
            />
            <span>{q.label}</span>
          </label>
        ))}
      </div>

      <div className="form-grid" style={{ marginTop: 10 }}>
        <label className="full">
          Incident / Root Cause Summary {requiresRca ? '(Mandatory) *' : ''}
          <textarea
            rows={2}
            value={rootCauseSummary}
            onChange={(e) => setRootCauseSummary(e.target.value)}
            placeholder="Summarize execution observations, deviations, or root cause analysis"
          />
        </label>
        <label>
          Corrective Actions
          <input
            value={correctiveActions}
            onChange={(e) => setCorrectiveActions(e.target.value)}
            placeholder="Follow-up remediation or runbook update"
          />
        </label>
        <label>
          Linked Incident ID (if any)
          <input
            value={incidentId}
            onChange={(e) => setIncidentId(e.target.value)}
            placeholder="e.g. INC-2026-00108"
          />
        </label>
        <label>
          Change Manager Sign-Off
          <input
            value={changeManagerSignoff}
            onChange={(e) => setChangeManagerSignoff(e.target.value)}
          />
        </label>
        <label>
          InfoSec Representative Sign-Off
          <input value={infoSecSignoff} onChange={(e) => setInfoSecSignoff(e.target.value)} />
        </label>
        <label className="full">
          System Owner Sign-Off
          <input
            value={systemOwnerSignoff}
            onChange={(e) => setSystemOwnerSignoff(e.target.value)}
          />
        </label>
      </div>

      <div className="modal-actions" style={{ marginTop: 12 }}>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => handleSubmit(false)}
        >
          <ShieldCheck size={14} /> Save / Update PIR Record
        </button>
        {change.status === 'VERIFYING' && (
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() => handleSubmit(true)}
          >
            <CheckCircle2 size={14} /> Sign-Off PIR &amp; Close RFC
          </button>
        )}
      </div>
    </div>
  );
}
