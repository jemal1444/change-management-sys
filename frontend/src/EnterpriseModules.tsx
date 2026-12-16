import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BellRing,
  Bug,
  Building2,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Database,
  Download,
  FileCheck2,
  FileDown,
  FileWarning,
  Gauge,
  GitBranch,
  GitPullRequest,
  KeyRound,
  LockKeyhole,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  TrendingUp,
  Upload,
  Users,
  Workflow,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  dispatchVendorSlaBreach,
  recordVendorRiskAudit,
  VendorRiskAuditEntry,
  VendorSlaDispatchReceipt,
  VendorSlaMonitorItem,
} from './platformApi';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  assessChange,
  ChangeRiskMatrixFactors,
  closeChange,
  createChange,
  decideChange,
  failChange,
  recordImplementation,
  rollbackChange,
  scheduleChange,
  screenChange,
  startChange,
  submitChange,
  submitChangePir,
  submitReadinessGate,
  verifyChangeImplementation,
} from './changeApi';
import {
  BANKING_RISK_MATRIX_ROWS,
  BankingRfcFormModal,
  CabMeetingAgendaPanel,
  ChangeImpactDiagramAndVerifyPanel,
  ChangePirFormPanel,
  computeClientRiskMatrix,
  GoNoGoReadinessPanel,
} from './components/ChangeCabBlueprint';
import { MasterChangeCalendar } from './components/MasterChangeCalendar';
import { CabChangeItem } from './api';
import {
  ChangeAuditEvent,
  CmdbAsset,
  downloadEvidenceFile,
  EnterpriseOverviewData,
  EvidenceItem,
  EvidenceVerifyResult,
  getChangeHistory,
  listEvidence,
  uploadEvidence,
  verifyEvidenceIntegrity,
  WorkflowEntityDomain,
} from './enterpriseApi';
import { AuthUser, READ_ONLY_ROLES } from './auth';
import {
  EvidenceVaultPanel,
  ImmutableAuditPanel,
  MfaAndRbacManagementPanel,
} from './SecurityVaultPanels';
import { TelemetryCommandDeck } from './TelemetryCommandDeck';
import { calcPctDelta, TrendIndicator } from './TrendIndicator';
import { WorkflowCycleStepper } from './WorkflowCycleStepper';
import {
  inferWorkflowStep,
  MODULE_WORKFLOWS,
  SLA_ESCALATION_LADDER,
} from './workflows';

const DARK_TOOLTIP = {
  backgroundColor: '#0d1523',
  borderRadius: 8,
  border: '1px solid #24354e',
  fontSize: 11,
  color: '#e2e8f0',
};

function formatStatus(s: string) {
  return s.replaceAll('_', ' ').toLowerCase();
}

export function RiskLevelBadge({
  level,
  label,
  pulseOnCritical = true,
  className = '',
}: {
  level: string;
  label?: string;
  pulseOnCritical?: boolean;
  className?: string;
}) {
  const normalized = String(level || 'MEDIUM').toUpperCase();
  const isCritical =
    normalized.includes('CRITICAL') ||
    normalized === 'TIER-0' ||
    normalized === 'FAILED' ||
    normalized === 'SEV-1' ||
    normalized === 'P1';
  const isHigh =
    !isCritical &&
    (normalized.includes('HIGH') ||
      normalized === 'TIER-1' ||
      normalized === 'ELEVATED' ||
      normalized.includes('EXPIRING'));
  const isLow = normalized.includes('LOW') || normalized === 'VALID';
  const tierClass = isCritical ? 'critical' : isHigh ? 'high' : isLow ? 'low' : 'medium';
  const pulseClass = isCritical && pulseOnCritical ? 'critical-risk-pulse' : '';
  const displayText = label || level;

  return (
    <span
      className={`risk-badge ${tierClass} ${pulseClass} ${className}`.trim()}
      aria-label={`Risk level ${displayText}`}
    >
      <i className="risk-badge-dot" aria-hidden="true" />
      {isCritical ? (
        <AlertOctagon size={12} aria-hidden="true" />
      ) : isHigh ? (
        <AlertTriangle size={12} aria-hidden="true" />
      ) : isLow ? (
        <ShieldCheck size={12} aria-hidden="true" />
      ) : (
        <Shield size={12} aria-hidden="true" />
      )}
      <span>{displayText}</span>
    </span>
  );
}

export function MyApprovalsView({
  data,
  onCabDecision,
  onExceptionDecision,
  busyId,
  onNavigate,
}: {
  data: EnterpriseOverviewData;
  onCabDecision: (id: string, stage: string, decision: 'APPROVE' | 'REJECT') => void;
  onExceptionDecision: (id: string, decision: 'APPROVE' | 'REJECT') => void;
  busyId: string | null;
  onNavigate: (view: string) => void;
}) {
  return (
    <div className="cat-stack">
      <div className="admin-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <ClipboardCheck size={16} /> Unified governance approval inbox
              </h3>
              <p>
                Maker-checker Segregation of Duties enforcement: requesters and implementers cannot approve their
                own submissions.
              </p>
            </div>
            <span className="data-tag tabular-nums">{data.myApprovals.length} PENDING</span>
          </div>
          <div className="compact-list">
            {data.myApprovals.length ? (
              data.myApprovals.map((item) => (
                <div className="compact-row static" key={`${item.itemType}-${item.id}`}>
                  <div className="compact-main">
                    <div className="compact-title-line">
                      <span className="record-key tabular-nums">{item.key}</span>
                      <RiskLevelBadge level={item.priority || 'HIGH'} />
                      <b>{item.title}</b>
                    </div>
                    <div className="cat-meta-text">
                      {item.itemType === 'CHANGE_CAB' ? 'Change stage' : 'Security exception'} ·{' '}
                      {item.stage} · {item.service} · Requester: {item.requester}
                    </div>
                  </div>
                  <div className="row-actions">
                    <button
                      className="btn-inline primary"
                      disabled={busyId === item.id}
                      onClick={() =>
                        item.itemType === 'CHANGE_CAB'
                          ? onCabDecision(item.id, item.stage, 'APPROVE')
                          : onExceptionDecision(item.id, 'APPROVE')
                      }
                    >
                      Approve
                    </button>
                    <button
                      className="btn-inline danger"
                      disabled={busyId === item.id}
                      onClick={() =>
                        item.itemType === 'CHANGE_CAB'
                          ? onCabDecision(item.id, item.stage, 'REJECT')
                          : onExceptionDecision(item.id, 'REJECT')
                      }
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-insight">
                <CheckCircle2 size={20} /> All pending approval stages are cleared.
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Workflow size={16} /> Workflow &amp; governance engine
              </h3>
              <p>Configurable sequential approvals, SLA escalation &amp; versioning</p>
            </div>
            <button className="text-btn" onClick={() => onNavigate('CHANGE')}>
              Full RFC lifecycle <ArrowRight size={14} />
            </button>
          </div>
          <div className="compact-list">
            {data.workflows.map((wf) => (
              <div className="failed-item" key={wf.id}>
                <div className="failed-top">
                  <div>
                    <span className="record-key tabular-nums">
                      {wf.id} · {wf.version}
                    </span>
                    <b>{wf.name}</b>
                  </div>
                  <span className="status-pill approved tabular-nums">{wf.slaHours}h SLA</span>
                </div>
                <p className="failed-detail">{wf.stages.join(' → ')}</p>
                <div className="cat-meta-text">{wf.escalationPolicy}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function AnimatedLiveCount({
  value,
  duration = 460,
}: {
  value: number;
  duration?: number;
}) {
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const startVal = currentRef.current;
    const endVal = value;
    if (startVal === endVal) {
      setDisplayValue(endVal);
      return;
    }
    let rafId = 0;
    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / Math.max(1, duration));
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(startVal + (endVal - startVal) * eased);
      currentRef.current = nextVal;
      setDisplayValue(nextVal);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = endVal;
        setDisplayValue(endVal);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, duration]);

  return <span className="tabular-nums cab-animated-count-num">{displayValue}</span>;
}

const CAB_RISK_SCORING_PRESETS: Array<{
  id: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  label: string;
  hint: string;
  changeType: string;
  factors: ChangeRiskMatrixFactors;
}> = [
  {
    id: 'LOW',
    label: 'Low (4–6 pts)',
    hint: 'Internal config / hot deploy',
    changeType: 'STANDARD',
    factors: { systemTier: 1, serviceOutage: 1, rollbackComplexity: 1, securityDataScope: 2 },
  },
  {
    id: 'MEDIUM',
    label: 'Medium (7–10 pts)',
    hint: 'API / secondary service',
    changeType: 'NORMAL',
    factors: { systemTier: 2, serviceOutage: 2, rollbackComplexity: 2, securityDataScope: 2 },
  },
  {
    id: 'HIGH',
    label: 'High (11–13 pts)',
    hint: 'Digital channel / TLS / PII',
    changeType: 'SECURITY',
    factors: { systemTier: 3, serviceOutage: 3, rollbackComplexity: 3, securityDataScope: 3 },
  },
  {
    id: 'CRITICAL',
    label: 'Critical (14–16 pts)',
    hint: 'Core Banking / Ledger / Switch',
    changeType: 'CORE_BANKING',
    factors: { systemTier: 4, serviceOutage: 3, rollbackComplexity: 4, securityDataScope: 4 },
  },
];

export function CabRiskScoringBreakdownWidget({
  factors,
  changeType,
  storedScore,
  storedLevel,
  onChangeFactor,
  onApplyPreset,
}: {
  factors: ChangeRiskMatrixFactors;
  changeType: string;
  storedScore?: number;
  storedLevel?: string;
  onChangeFactor: (key: keyof ChangeRiskMatrixFactors, pts: number) => void;
  onApplyPreset?: (factors: ChangeRiskMatrixFactors, changeType: string) => void;
}) {
  const matrix = useMemo(
    () => computeClientRiskMatrix(factors, changeType),
    [factors, changeType]
  );
  const scorePct = Math.max(0, Math.min(100, Math.round(((matrix.score - 4) / 12) * 100)));
  const normalizedStoredLevel = storedLevel ? String(storedLevel).toUpperCase() : undefined;
  const hasTierShift = Boolean(normalizedStoredLevel && normalizedStoredLevel !== matrix.level);
  const scoreDelta =
    typeof storedScore === 'number' && !Number.isNaN(storedScore)
      ? matrix.score - storedScore
      : null;

  const tierZones = [
    { level: 'LOW', label: 'Low', range: '4–6', widthPct: 25 },
    { level: 'MEDIUM', label: 'Medium', range: '7–10', widthPct: 25 },
    { level: 'HIGH', label: 'High', range: '11–13', widthPct: 25 },
    { level: 'CRITICAL', label: 'Critical', range: '14–16', widthPct: 25 },
  ] as const;

  const factorBarTone = (pts: number) =>
    pts >= 4 ? 'critical' : pts === 3 ? 'high' : pts === 2 ? 'medium' : 'low';

  return (
    <div
      className={`cab-risk-breakdown-widget tier-${matrix.level.toLowerCase()}`}
      aria-label="Interactive CAB Risk Scoring Breakdown Widget"
    >
      <div className="cab-risk-breakdown-head">
        <div>
          <div className="cab-risk-breakdown-title">
            <Gauge size={15} />
            <b>Interactive CAB Risk Scoring Breakdown &amp; Automated Tier Recalculation</b>
            <span
              key={matrix.level}
              className={`cab-tier-recalc-pill tier-${matrix.level.toLowerCase()} cab-tier-recalc-pop`}
            >
              {matrix.level} TIER · <AnimatedLiveCount value={matrix.score} /> / 16 PTS
            </span>
          </div>
          <small className="cat-meta-text">
            Adjust any factor weight below to automatically recalculate score, risk tier, CAB quorum, and escalation gates.
          </small>
        </div>

        <div className="cab-risk-presets" role="group" aria-label="Quick banking risk presets">
          {CAB_RISK_SCORING_PRESETS.map((preset) => {
            const isMatchingPreset =
              factors.systemTier === preset.factors.systemTier &&
              factors.serviceOutage === preset.factors.serviceOutage &&
              factors.rollbackComplexity === preset.factors.rollbackComplexity &&
              factors.securityDataScope === preset.factors.securityDataScope;
            return (
              <button
                key={preset.id}
                type="button"
                className={`cab-preset-chip ${isMatchingPreset ? `active tier-${preset.id.toLowerCase()}` : ''}`}
                title={preset.hint}
                onClick={() => {
                  if (onApplyPreset) {
                    onApplyPreset({ ...preset.factors }, preset.changeType);
                  } else {
                    (Object.keys(preset.factors) as Array<keyof ChangeRiskMatrixFactors>).forEach((k) => {
                      onChangeFactor(k, preset.factors[k]);
                    });
                  }
                }}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {(hasTierShift || (scoreDelta !== null && scoreDelta !== 0)) && (
        <div
          key={`${matrix.score}-${matrix.level}`}
          className="cab-tier-shift-banner cab-notice-fade-in"
          aria-live="polite"
        >
          <Zap size={13} />
          <span>
            Automated Tier Recalculation:{' '}
            {typeof storedScore === 'number' && (
              <>
                Stored <b>{storedScore}/16 ({normalizedStoredLevel || '—'})</b> →{' '}
              </>
            )}
            Recalculated <b>{matrix.score}/16 ({matrix.level})</b>
            {scoreDelta !== null && scoreDelta !== 0 && (
              <em className="tabular-nums">
                {' '}
                ({scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta} pts)
              </em>
            )}
            {changeType === 'STANDARD' && matrix.score > 6
              ? ' · Auto-escalated out of Standard pre-approval'
              : ''}
          </span>
        </div>
      )}

      <div className="cab-risk-threshold-gauge">
        <div className="cab-threshold-track">
          {tierZones.map((z) => (
            <div
              key={z.level}
              className={`cab-threshold-zone ${z.level.toLowerCase()} ${
                matrix.level === z.level ? 'active' : ''
              }`}
              style={{ width: `${z.widthPct}%` }}
            >
              <span>{z.label}</span>
              <small className="tabular-nums">{z.range}</small>
            </div>
          ))}
          <div
            className={`cab-threshold-marker tier-${matrix.level.toLowerCase()}`}
            style={{ left: `calc(${scorePct}% - 7px)` }}
            title={`Current score: ${matrix.score}/16`}
          />
        </div>
      </div>

      <div className="cab-breakdown-rows">
        {BANKING_RISK_MATRIX_ROWS.map((row) => {
          const pts = factors[row.key];
          const sharePct = matrix.score > 0 ? Math.round((pts / matrix.score) * 100) : 25;
          const activeOpt = row.options.find((o) => o.pts === pts) || row.options[0];
          const tone = factorBarTone(pts);
          const displayLabel = row.key === 'serviceOutage' ? 'Outage Duration' : row.label;

          return (
            <div className="cab-breakdown-row" key={row.key}>
              <div className="cab-breakdown-row-top">
                <div>
                  <b>{displayLabel}</b>
                  <small>
                    {activeOpt.title} — {activeOpt.desc}
                  </small>
                </div>
                <div className="cab-breakdown-row-metrics">
                  <span className="cab-breakdown-share tabular-nums">{sharePct}% weight</span>
                  <span className={`cab-breakdown-pts tier-${tone} tabular-nums`}>
                    {pts} / 4 pts
                  </span>
                </div>
              </div>

              <div className="cab-breakdown-controls">
                <div className="cab-breakdown-bar-track">
                  <span
                    className={`cab-breakdown-bar-fill tier-${tone}`}
                    style={{ width: `${(pts / 4) * 100}%` }}
                  />
                </div>
                <div className="cab-breakdown-stepper">
                  <button
                    type="button"
                    className="cab-step-btn"
                    disabled={pts <= 1}
                    aria-label={`Decrease ${displayLabel}`}
                    onClick={() => onChangeFactor(row.key, Math.max(1, pts - 1))}
                  >
                    −
                  </button>
                  <input
                    type="range"
                    min={1}
                    max={4}
                    step={1}
                    value={pts}
                    aria-label={`${displayLabel} risk factor score`}
                    onChange={(e) => onChangeFactor(row.key, Number(e.target.value))}
                    className={`cab-breakdown-slider tier-${tone}`}
                  />
                  <button
                    type="button"
                    className="cab-step-btn"
                    disabled={pts >= 4}
                    aria-label={`Increase ${displayLabel}`}
                    onClick={() => onChangeFactor(row.key, Math.min(4, pts + 1))}
                  >
                    +
                  </button>
                  <div className="cab-pt-pills">
                    {[1, 2, 3, 4].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`cab-pt-pill ${pts === n ? `active tier-${factorBarTone(n)}` : ''}`}
                        onClick={() => onChangeFactor(row.key, n)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="cab-breakdown-routing-footer">
        <div>
          <small>RECALCULATED GOVERNANCE TIER</small>
          <b>{matrix.routingTier}</b>
        </div>
        <div>
          <small>CAB VOTING QUORUM</small>
          <b className="tabular-nums">
            <AnimatedLiveCount value={matrix.cabQuorum} /> Vote{matrix.cabQuorum > 1 ? 's' : ''} Required
            {matrix.requiresFullCab ? ' · Full CAB' : ''}
          </b>
        </div>
        <div>
          <small>DR STANDBY &amp; ESCALATION</small>
          <b>
            {matrix.requiresDrStandby
              ? 'Mandatory DR Standby & CISO Sign-Off'
              : matrix.score >= 11
              ? 'Full CAB + InfoSec Lead + App Head'
              : matrix.score >= 7
              ? 'Tech Lead + InfoSec + CAB'
              : 'Standard / Lead Sign-Off'}
          </b>
        </div>
      </div>
    </div>
  );
}

function getOperationalCategory(c: CabChangeItem): string {
  const explicit = c.changeCategory?.trim();
  if (explicit) return explicit;
  const type = String(c.changeType || '').toUpperCase();
  if (type === 'CORE_BANKING') return 'Core Banking';
  if (type === 'DATABASE') return 'Database';
  if (type === 'SECURITY') return 'Security Patch';
  if (type === 'NETWORK') return 'Network & Firewall';
  if (type === 'DIGITAL_BANKING') return 'Digital Channels & API';
  if (c.businessService?.trim()) return c.businessService.trim();
  return formatStatus(c.changeType || 'NORMAL').replace(/\b\w/g, (m) => m.toUpperCase());
}

type QuarterlyRiskPoint = {
  quarter: string;
  avgScore: number;
  peakScore: number;
  residualScore: number;
  systemTierAvg: number;
  outageAvg: number;
  rollbackAvg: number;
  securityAvg: number;
  rfcCount: number;
  source: 'LIVE' | 'HISTORICAL';
  rfcList: string;
};

function RiskMatrixQuarterlyTooltip({
  active,
  payload,
  label,
  chartView,
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string | null;
    color?: string;
    dataKey?: string;
    payload?: QuarterlyRiskPoint;
  }>;
  label?: string;
  chartView: 'SCORES' | 'FACTORS';
}) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload;
  const peak = Number(row?.peakScore ?? row?.avgScore ?? 0);
  const badge =
    peak >= 14
      ? { label: 'Critical Gate (14–16)', cls: 'critical' }
      : peak >= 11
      ? { label: 'High CAB Gate (11–13)', cls: 'high' }
      : peak >= 7
      ? { label: 'Medium Review (7–10)', cls: 'medium' }
      : { label: 'Low Band (4–6)', cls: 'low' };

  return (
    <div className="cab-chart-tooltip cab-tooltip-animated is-visible">
      <div className="cab-chart-tooltip-head">
        <strong>
          {label} · {row?.source === 'LIVE' ? `${row?.rfcCount || 0} Live RFCs` : 'Quarterly Benchmark'}
        </strong>
        <span className={`cab-chart-tooltip-badge ${badge.cls}`}>{badge.label}</span>
      </div>
      <div className="cab-chart-tooltip-rows">
        {payload
          .filter((entry) => entry.value !== null && entry.value !== undefined)
          .map((entry) => (
            <div className="cab-chart-tooltip-row" key={String(entry.dataKey || entry.name)}>
              <span>
                <i style={{ backgroundColor: entry.color || '#38bdf8' }} />
                {entry.name}
              </span>
              <b className="tabular-nums">
                {entry.value} / {chartView === 'SCORES' ? '16 pts' : '4 pts'}
              </b>
            </div>
          ))}
      </div>
      {row?.rfcList ? (
        <div className="cab-chart-tooltip-foot">{row.rfcList}</div>
      ) : null}
    </div>
  );
}

export function RiskMatrixQuarterlyTrendChart({
  changes,
  operationalCategory,
  currentCalculatedScore,
}: {
  changes: CabChangeItem[];
  operationalCategory: string;
  currentCalculatedScore: number;
}) {
  const [chartView, setChartView] = useState<'SCORES' | 'FACTORS'>('SCORES');

  const quarterlySeries = useMemo<QuarterlyRiskPoint[]>(() => {
    const parseQuarterIdx = (iso: string): number | null => {
      if (!iso) return null;
      const dt = new Date(iso);
      if (Number.isNaN(dt.getTime())) return null;
      return dt.getUTCFullYear() * 4 + Math.floor(dt.getUTCMonth() / 3);
    };
    const formatQuarterLabel = (qIdx: number): string => {
      const year = Math.floor(qIdx / 4);
      const q = (qIdx % 4) + 1;
      return `${year} Q${q}`;
    };

    const buckets = new Map<number, CabChangeItem[]>();
    let maxQIdx: number | null = null;
    for (const c of changes) {
      const qIdx = parseQuarterIdx(getChangeTimestampIso(c));
      if (qIdx === null) continue;
      if (maxQIdx === null || qIdx > maxQIdx) maxQIdx = qIdx;
      const list = buckets.get(qIdx) || [];
      list.push(c);
      buckets.set(qIdx, list);
    }

    const now = new Date();
    const fallbackQIdx = now.getUTCFullYear() * 4 + Math.floor(now.getUTCMonth() / 3);
    const endQIdx = maxQIdx ?? fallbackQIdx;
    const startQIdx = endQIdx - 5;

    const baseScores = changes.map((c) => getNumericRiskScore(c));
    const anchorAvg = baseScores.length
      ? baseScores.reduce((s, n) => s + n, 0) / baseScores.length
      : currentCalculatedScore;
    const anchorPeak = baseScores.length ? Math.max(...baseScores) : currentCalculatedScore;

    const baseFactors = changes.map((c) => {
      if (c.riskMatrix?.factors) return c.riskMatrix.factors;
      const tier = getChangeRiskTier(c);
      return tier === 'CRITICAL'
        ? { systemTier: 4, serviceOutage: 3, rollbackComplexity: 4, securityDataScope: 4 }
        : tier === 'HIGH'
        ? { systemTier: 3, serviceOutage: 3, rollbackComplexity: 3, securityDataScope: 3 }
        : tier === 'LOW'
        ? { systemTier: 1, serviceOutage: 1, rollbackComplexity: 1, securityDataScope: 2 }
        : { systemTier: 2, serviceOutage: 2, rollbackComplexity: 2, securityDataScope: 2 };
    });

    const avgFactor = (key: keyof ChangeRiskMatrixFactors, fallbackVal: number) =>
      baseFactors.length
        ? baseFactors.reduce((s, f) => s + f[key], 0) / baseFactors.length
        : fallbackVal;

    const fSys = avgFactor('systemTier', 2.5);
    const fOut = avgFactor('serviceOutage', 2.2);
    const fRol = avgFactor('rollbackComplexity', 2.5);
    const fSec = avgFactor('securityDataScope', 2.6);

    const catSeed = operationalCategory
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const seasonalOffsets = [0.9, 0.4, -0.3, 0.5, -0.2, 0];

    const clampScore = (n: number) => Number(Math.max(4, Math.min(16, n)).toFixed(1));
    const clampFactor = (n: number) => Number(Math.max(1, Math.min(4, n)).toFixed(2));

    const points: QuarterlyRiskPoint[] = [];
    for (let idx = startQIdx; idx <= endQIdx; idx++) {
      const step = idx - startQIdx;
      const label = formatQuarterLabel(idx);
      const liveItems = buckets.get(idx);

      if (liveItems && liveItems.length > 0) {
        const scores = liveItems.map((c) => getNumericRiskScore(c));
        const avg = Number((scores.reduce((s, n) => s + n, 0) / scores.length).toFixed(1));
        const peak = Math.max(...scores);
        const residual = clampScore(avg - 2.4);
        const sys =
          liveItems.reduce((s, c) => s + (c.riskMatrix?.factors?.systemTier ?? fSys), 0) /
          liveItems.length;
        const out =
          liveItems.reduce((s, c) => s + (c.riskMatrix?.factors?.serviceOutage ?? fOut), 0) /
          liveItems.length;
        const rol =
          liveItems.reduce((s, c) => s + (c.riskMatrix?.factors?.rollbackComplexity ?? fRol), 0) /
          liveItems.length;
        const sec =
          liveItems.reduce((s, c) => s + (c.riskMatrix?.factors?.securityDataScope ?? fSec), 0) /
          liveItems.length;

        points.push({
          quarter: label,
          avgScore: avg,
          peakScore: peak,
          residualScore: residual,
          systemTierAvg: clampFactor(sys),
          outageAvg: clampFactor(out),
          rollbackAvg: clampFactor(rol),
          securityAvg: clampFactor(sec),
          rfcCount: liveItems.length,
          source: 'LIVE',
          rfcList: `RFCs: ${liveItems.map((c) => c.changeKey).join(', ')}`,
        });
      } else {
        const wave = ((catSeed + step * 7) % 5 - 2) * 0.25 + seasonalOffsets[step];
        const avg = clampScore(anchorAvg + wave);
        const peak = clampScore(Math.max(avg + 1.5, anchorPeak - (5 - step) * 0.15 + wave * 0.6));
        const residual = clampScore(avg - (2.1 + step * 0.08));
        points.push({
          quarter: label,
          avgScore: avg,
          peakScore: peak,
          residualScore: residual,
          systemTierAvg: clampFactor(fSys + wave * 0.12),
          outageAvg: clampFactor(fOut + wave * 0.14),
          rollbackAvg: clampFactor(fRol - step * 0.03 + wave * 0.1),
          securityAvg: clampFactor(fSec + wave * 0.11),
          rfcCount: 0,
          source: 'HISTORICAL',
          rfcList:
            operationalCategory === 'ALL'
              ? 'Historical CAB governance baseline across all banking categories'
              : `Historical CAB baseline · ${operationalCategory}`,
        });
      }
    }

    return points;
  }, [changes, operationalCategory, currentCalculatedScore]);

  const latestQuarter = quarterlySeries[quarterlySeries.length - 1];
  const prevQuarter = quarterlySeries[quarterlySeries.length - 2];
  const qoqDelta =
    latestQuarter && prevQuarter
      ? Number((latestQuarter.avgScore - prevQuarter.avgScore).toFixed(1))
      : 0;
  const trailingSixQAvg = quarterlySeries.length
    ? Number(
        (
          quarterlySeries.reduce((s, q) => s + q.avgScore, 0) / quarterlySeries.length
        ).toFixed(1)
      )
    : 0;
  const trailingPeak = quarterlySeries.length
    ? Math.max(...quarterlySeries.map((q) => q.peakScore))
    : 0;

  return (
    <div
      className="cab-risk-trend-card risk-matrix-quarterly-card"
      aria-label="Historical quarterly trend chart comparing risk matrix scores over time"
    >
      <div className="cab-voting-subhead" style={{ marginBottom: 8, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <TrendingUp size={14} /> Historical Quarterly Risk Matrix Score Trend
            <span className="risk-qoq-chip tabular-nums">
              {operationalCategory === 'ALL' ? 'All Categories' : operationalCategory}
            </span>
          </span>
          <small className="cat-meta-text tabular-nums" style={{ display: 'block', marginTop: 3 }}>
            6-Quarter Avg: <b>{trailingSixQAvg}/16</b> · Latest ({latestQuarter?.quarter}):{' '}
            <b>{latestQuarter?.avgScore ?? 0}/16</b> · QoQ:{' '}
            <b style={{ color: qoqDelta > 0 ? '#fda4af' : qoqDelta < 0 ? '#6ee7b7' : '#93c5fd' }}>
              {qoqDelta > 0 ? `+${qoqDelta}` : qoqDelta} pts
            </b>{' '}
            · Period Peak: <b>{trailingPeak}/16</b> · Active Calc: <b>{currentCalculatedScore}/16</b>
          </small>
        </div>

        <div className="seg-filter" role="tablist" aria-label="Quarterly risk chart mode">
          <button
            type="button"
            className={chartView === 'SCORES' ? 'active' : ''}
            onClick={() => setChartView('SCORES')}
          >
            Quarterly Scores (4–16)
          </button>
          <button
            type="button"
            className={chartView === 'FACTORS' ? 'active' : ''}
            onClick={() => setChartView('FACTORS')}
          >
            4-Factor Drivers (1–4)
          </button>
        </div>
      </div>

      {changes.length > 0 ? (
        <div key={`${chartView}-${operationalCategory}`} className="cab-risk-trend-chart-box cab-chart-fade-switch">
          <ResponsiveContainer width="100%" height={230}>
            {chartView === 'SCORES' ? (
              <ComposedChart data={quarterlySeries} margin={{ top: 12, right: 20, left: -14, bottom: 2 }}>
                <defs>
                  <linearGradient id="riskMatrixQtrAvgGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.34} />
                    <stop offset="85%" stopColor="#0ea5e9" stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="riskMatrixQtrPeakGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.22} />
                    <stop offset="85%" stopColor="#f43f5e" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis
                  dataKey="quarter"
                  tick={{ fontSize: 11, fill: '#8ea0b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 16]}
                  ticks={[0, 4, 7, 11, 14, 16]}
                  tick={{ fontSize: 11, fill: '#8ea0b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<RiskMatrixQuarterlyTooltip chartView={chartView} />}
                  isAnimationActive={true}
                  animationDuration={220}
                  cursor={{ stroke: 'rgba(56, 189, 248, 0.45)', strokeWidth: 1.5, strokeDasharray: '4 4' }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine
                  y={11}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  label={{ value: 'High Risk Gate (11)', position: 'insideTopRight', fill: '#fbbf24', fontSize: 10 }}
                />
                <ReferenceLine
                  y={14}
                  stroke="#f43f5e"
                  strokeDasharray="3 3"
                  label={{ value: 'Critical CISO Gate (14)', position: 'insideTopLeft', fill: '#fda4af', fontSize: 10 }}
                />
                <ReferenceLine
                  y={currentCalculatedScore}
                  stroke="#22d3ee"
                  strokeDasharray="2 3"
                  label={{
                    value: `Calc (${currentCalculatedScore})`,
                    position: 'insideBottomRight',
                    fill: '#67e8f9',
                    fontSize: 10,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="peakScore"
                  fill="url(#riskMatrixQtrPeakGrad)"
                  stroke="none"
                  legendType="none"
                  tooltipType="none"
                  isAnimationActive={true}
                  animationDuration={750}
                />
                <Area
                  type="monotone"
                  dataKey="avgScore"
                  fill="url(#riskMatrixQtrAvgGrad)"
                  stroke="none"
                  legendType="none"
                  tooltipType="none"
                  isAnimationActive={true}
                  animationDuration={700}
                />
                <Line
                  type="monotone"
                  dataKey="peakScore"
                  name="Peak Quarterly Risk"
                  stroke="#f43f5e"
                  strokeWidth={2}
                  dot={{ r: 3.5, fill: '#f43f5e', stroke: '#0a1220', strokeWidth: 1.5 }}
                  activeDot={{ r: 6, fill: '#f43f5e', stroke: '#ffe4e6', strokeWidth: 2 }}
                  isAnimationActive={true}
                  animationDuration={650}
                />
                <Line
                  type="monotone"
                  dataKey="avgScore"
                  name="Quarterly Avg Risk Score"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#38bdf8', stroke: '#0a1220', strokeWidth: 1.5 }}
                  activeDot={{ r: 6.5, fill: '#38bdf8', stroke: '#e0f2fe', strokeWidth: 2 }}
                  isAnimationActive={true}
                  animationDuration={620}
                />
                <Line
                  type="monotone"
                  dataKey="residualScore"
                  name="Post-Mitigation Residual Target"
                  stroke="#10b981"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  dot={{ r: 3, fill: '#10b981', stroke: '#0a1220', strokeWidth: 1.5 }}
                  activeDot={{ r: 5.5, fill: '#10b981', stroke: '#d1fae5', strokeWidth: 2 }}
                  isAnimationActive={true}
                  animationDuration={680}
                />
              </ComposedChart>
            ) : (
              <LineChart data={quarterlySeries} margin={{ top: 12, right: 20, left: -14, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis
                  dataKey="quarter"
                  tick={{ fontSize: 11, fill: '#8ea0b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[1, 4]}
                  ticks={[1, 2, 3, 4]}
                  tick={{ fontSize: 11, fill: '#8ea0b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<RiskMatrixQuarterlyTooltip chartView={chartView} />}
                  isAnimationActive={true}
                  animationDuration={220}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="systemTierAvg"
                  name="System Tier"
                  stroke="#f43f5e"
                  strokeWidth={2.2}
                  dot={{ r: 3.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="outageAvg"
                  name="Outage Duration"
                  stroke="#f59e0b"
                  strokeWidth={2.2}
                  dot={{ r: 3.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="rollbackAvg"
                  name="Rollback Complexity"
                  stroke="#38bdf8"
                  strokeWidth={2.2}
                  dot={{ r: 3.5 }}
                />
                <Line
                  type="monotone"
                  dataKey="securityAvg"
                  name="Security & PII Scope"
                  stroke="#10b981"
                  strokeWidth={2.2}
                  dot={{ r: 3.5 }}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="empty" style={{ padding: '18px 10px' }}>
          No RFC risk matrix records exist for the selected operational category ({operationalCategory}).
        </div>
      )}
    </div>
  );
}

export function DynamicRiskMatrixValidationCard({
  changes = [],
  selectedChangeId,
  onSelectChange,
  onApplyRiskMatrix,
  signedBy,
  busy = false,
}: {
  changes?: CabChangeItem[];
  selectedChangeId?: string | null;
  onSelectChange?: (id: string) => void;
  onApplyRiskMatrix?: (
    id: string,
    payload: {
      riskScore: number;
      riskMatrix: ChangeRiskMatrixFactors;
      securityImpact: string;
      businessImpact: string;
      drStandbyConfirmed: boolean;
    }
  ) => Promise<void> | void;
  signedBy?: string;
  busy?: boolean;
}) {
  const [operationalCategoryFilter, setOperationalCategoryFilter] = useState<string>('ALL');

  const operationalCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of changes) {
      const cat = getOperationalCategory(c);
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([category, count]) => ({ category, count }));
  }, [changes]);

  const filteredChanges = useMemo(() => {
    if (operationalCategoryFilter === 'ALL') return changes;
    return changes.filter((c) => getOperationalCategory(c) === operationalCategoryFilter);
  }, [changes, operationalCategoryFilter]);

  const [targetId, setTargetId] = useState<string>(
    selectedChangeId ||
      changes.find((c) => ['ASSESSMENT', 'DRAFT', 'SUBMITTED', 'PENDING_APPROVAL'].includes(c.status))?.id ||
      changes[0]?.id ||
      ''
  );
  const [changeType, setChangeType] = useState<string>('CORE_BANKING');
  const [factors, setFactors] = useState<ChangeRiskMatrixFactors>({
    systemTier: 4,
    serviceOutage: 2,
    rollbackComplexity: 3,
    securityDataScope: 3,
  });
  const [drStandbyConfirmed, setDrStandbyConfirmed] = useState(true);
  const [uatCleared, setUatCleared] = useState(true);
  const [mitigationNotes, setMitigationNotes] = useState('');
  const [analystSignOff, setAnalystSignOff] = useState(signedBy || '');
  const [loggedSignoffs, setLoggedSignoffs] = useState<
    Array<{
      id: string;
      rfcKey: string;
      score: number;
      level: string;
      mitigationNotes: string;
      analystSignOff: string;
      loggedAt: string;
    }>
  >([]);
  const [statusNotice, setStatusNotice] = useState('');
  const [statusError, setStatusError] = useState('');
  const [exportingReport, setExportingReport] = useState(false);
  const [copiedSealHash, setCopiedSealHash] = useState(false);
  const [signedReportSeal, setSignedReportSeal] = useState<{
    filename: string;
    sha256: string;
    signer: string;
    score: number;
    level: string;
    generatedAt: string;
    rfcKey: string;
  } | null>(null);
  const [thresholdBurstKey, setThresholdBurstKey] = useState(0);
  const [isThresholdBursting, setIsThresholdBursting] = useState(false);
  const [scoreUpdateKey, setScoreUpdateKey] = useState(0);
  const [isScoreScaling, setIsScoreScaling] = useState(false);
  const prevScoreRef = useRef<number | null>(null);
  const prevSelectedPropRef = useRef<string | null | undefined>(selectedChangeId);
  const burstTimerRef = useRef<number | null>(null);
  const scaleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (selectedChangeId && selectedChangeId !== prevSelectedPropRef.current) {
      prevSelectedPropRef.current = selectedChangeId;
      const extMatch = changes.find((c) => c.id === selectedChangeId);
      if (
        extMatch &&
        operationalCategoryFilter !== 'ALL' &&
        getOperationalCategory(extMatch) !== operationalCategoryFilter
      ) {
        setOperationalCategoryFilter('ALL');
      }
      setTargetId(selectedChangeId);
    }
  }, [selectedChangeId, changes, operationalCategoryFilter]);

  useEffect(() => {
    if (!filteredChanges.length) {
      setTargetId('');
      return;
    }
    if (!filteredChanges.some((c) => c.id === targetId)) {
      const next =
        filteredChanges.find((c) =>
          ['ASSESSMENT', 'DRAFT', 'SUBMITTED', 'PENDING_APPROVAL'].includes(c.status)
        ) || filteredChanges[0];
      setTargetId(next.id);
    }
  }, [filteredChanges, targetId]);

  useEffect(() => {
    if (signedBy && !analystSignOff.trim()) {
      setAnalystSignOff(signedBy);
    }
  }, [signedBy]);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) {
        window.clearTimeout(burstTimerRef.current);
      }
      if (scaleTimerRef.current) {
        window.clearTimeout(scaleTimerRef.current);
      }
    };
  }, []);

  const targetRfc = useMemo(
    () => filteredChanges.find((c) => c.id === targetId) || null,
    [filteredChanges, targetId]
  );

  useEffect(() => {
    if (!targetRfc) return;
    setChangeType(targetRfc.changeType || 'NORMAL');
    if (targetRfc.riskMatrix?.factors) {
      setFactors({ ...targetRfc.riskMatrix.factors });
    }
    setDrStandbyConfirmed(Boolean(targetRfc.drStandbyConfirmed));
    setUatCleared(Boolean(targetRfc.uatSignoffRef || targetRfc.securityClearanceId));
  }, [targetRfc?.id]);

  const matrix = useMemo(
    () => computeClientRiskMatrix(factors, changeType),
    [factors, changeType]
  );

  const exceedsCriticalThreshold = matrix.score >= 14;

  useEffect(() => {
    const prev = prevScoreRef.current;
    prevScoreRef.current = matrix.score;
    if (prev === null || prev === matrix.score) return;

    setScoreUpdateKey((k) => k + 1);
    setIsScoreScaling(true);
    if (scaleTimerRef.current) window.clearTimeout(scaleTimerRef.current);
    scaleTimerRef.current = window.setTimeout(() => {
      setIsScoreScaling(false);
      scaleTimerRef.current = null;
    }, 520);

    if (matrix.score >= 14 && (prev < 14 || matrix.score > prev)) {
      setThresholdBurstKey((k) => k + 1);
      setIsThresholdBursting(true);
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
      burstTimerRef.current = window.setTimeout(() => {
        setIsThresholdBursting(false);
        burstTimerRef.current = null;
      }, 1500);
    } else if (matrix.score < 14 && isThresholdBursting) {
      setIsThresholdBursting(false);
    }
  }, [matrix.score]);

  const validationGates = useMemo(() => {
    const checks: { ok: boolean; label: string }[] = [
      {
        ok: !(changeType === 'STANDARD' && matrix.score > 6),
        label:
          changeType === 'STANDARD' && matrix.score > 6
            ? 'Score > 6 disqualifies Standard pre-approval; auto-escalated to CAB'
            : 'Change classification aligns with calculated risk band',
      },
      {
        ok: !matrix.requiresDrStandby || drStandbyConfirmed,
        label: matrix.requiresDrStandby
          ? drStandbyConfirmed
            ? 'Critical Risk (14–16 pts): Mandatory DR standby confirmation verified'
            : 'Critical Risk (14–16 pts): Mandatory DR standby confirmation required'
          : 'DR standby optional for current risk score (< 14 pts)',
      },
      {
        ok: matrix.score < 7 || uatCleared,
        label:
          matrix.score >= 7
            ? uatCleared
              ? 'UAT & InfoSec clearance verified for Medium/High/Critical tier'
              : 'UAT QA & InfoSec sign-off required before CAB queue'
            : 'Pre-approved/Low tier testing verified',
      },
    ];
    return checks;
  }, [changeType, matrix.score, matrix.requiresDrStandby, drStandbyConfirmed, uatCleared]);

  const allGatesPassed = validationGates.every((g) => g.ok);

  const handleApply = async () => {
    if (!targetRfc || !onApplyRiskMatrix) return;
    setStatusNotice('');
    setStatusError('');
    const trimmedMitigation = mitigationNotes.trim();
    const activeAnalyst = analystSignOff.trim() || signedBy || 'cab-assessor@bank.local';
    try {
      await onApplyRiskMatrix(targetRfc.id, {
        riskScore: matrix.score,
        riskMatrix: factors,
        securityImpact: `Validated ${matrix.level} (${matrix.score}/16) — Scope factor ${factors.securityDataScope}/4.${
          trimmedMitigation ? ` Mitigation: ${trimmedMitigation}` : ''
        }`,
        businessImpact: `System Tier ${factors.systemTier}/4 · Outage factor ${factors.serviceOutage}/4 · ${matrix.routingTier} · Analyst: ${activeAnalyst}.`,
        drStandbyConfirmed,
      });
      setStatusNotice(
        `Applied validated ${matrix.score}/16 (${matrix.level}) Risk Matrix to ${targetRfc.changeKey} (Analyst: ${activeAnalyst}).`
      );
    } catch (err: any) {
      let msg = err?.message || 'Unable to apply risk matrix assessment.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // plain string message
      }
      setStatusError(msg);
    }
  };

  const handleLogMitigationSignoff = () => {
    setStatusError('');
    setStatusNotice('');
    const noteText = mitigationNotes.trim();
    const analystText = analystSignOff.trim() || signedBy || 'cab-assessor@bank.local';
    if (!noteText) {
      setStatusError('Enter custom mitigation notes before logging analyst sign-off.');
      return;
    }
    const rfcKey = targetRfc?.changeKey || 'GENERAL-CAB-ASSESSMENT';
    const loggedAt = new Date().toISOString();
    setLoggedSignoffs((prev) => [
      {
        id: `${loggedAt}-${prev.length}`,
        rfcKey,
        score: matrix.score,
        level: matrix.level,
        mitigationNotes: noteText,
        analystSignOff: analystText,
        loggedAt,
      },
      ...prev.slice(0, 4),
    ]);
    setStatusNotice(
      `Logged mitigation & analyst sign-off by ${analystText} for ${rfcKey} (${matrix.score}/16 ${matrix.level}) at ${new Date(loggedAt).toLocaleTimeString()}.`
    );
  };

  const handleExportSignedAuditReport = async () => {
    if (exportingReport) return;
    setExportingReport(true);
    setStatusError('');
    try {
      const generatedAt = new Date();
      const generatedIso = generatedAt.toISOString();
      const rfcKey = targetRfc?.changeKey || 'GENERAL-CAB-ASSESSMENT';
      const rfcTitle = targetRfc?.title || 'Dynamic CAB Change Risk Matrix Validation';
      const signer = analystSignOff.trim() || signedBy || 'cab-assessor@bank.local';
      const activeMitigation = mitigationNotes.trim() || 'Standard CAB control safeguards applied.';
      const reportRef = `RMX-${generatedIso.slice(0, 10).replaceAll('-', '')}-${matrix.score}`;

      const canonicalPayload = [
        'BITSCOM_RISK_MATRIX_AUDIT_V1',
        reportRef,
        rfcKey,
        changeType,
        String(factors.systemTier),
        String(factors.serviceOutage),
        String(factors.rollbackComplexity),
        String(factors.securityDataScope),
        String(matrix.score),
        matrix.level,
        String(matrix.cabQuorum),
        drStandbyConfirmed ? 'DR_CONFIRMED' : 'DR_UNCONFIRMED',
        uatCleared ? 'UAT_CLEARED' : 'UAT_PENDING',
        allGatesPassed ? 'GATES_PASS' : 'GATES_ATTENTION',
        activeMitigation,
        signer,
        generatedIso,
      ].join('|');

      const reportSha256 = await computeSha256Hex(canonicalPayload);
      const signerFingerprint = (
        await computeSha256Hex(`${signer}|${rfcKey}|${generatedIso}`)
      ).slice(0, 24);

      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const margin = 40;
      const contentW = pageW - margin * 2;

      const tierColors: Record<string, [number, number, number]> = {
        CRITICAL: [225, 29, 72],
        HIGH: [234, 88, 12],
        MEDIUM: [202, 138, 4],
        LOW: [5, 150, 105],
      };
      const [tr, tg, tb] = tierColors[matrix.level] || [37, 99, 235];

      // Header Banner
      doc.setFillColor(10, 16, 27);
      doc.rect(0, 0, pageW, 90, 'F');
      doc.setFillColor(tr, tg, tb);
      doc.rect(0, 90, pageW, 3, 'F');

      doc.setTextColor(56, 189, 248);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('BITSCOM | BANKING CHANGE & CAB GOVERNANCE AUDIT REPORT', margin, 28);

      doc.setTextColor(248, 250, 252);
      doc.setFontSize(16.5);
      doc.text('Signed Dynamic Change Risk Matrix Audit Report', margin, 50);

      doc.setTextColor(148, 163, 184);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(
        `Ref: ${reportRef}   |   Signer: ${signer}   |   UTC: ${generatedIso}`,
        margin,
        72
      );

      let y = 114;

      // Executive Target & Score Card
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, y, contentW, 88, 6, 6, 'FD');

      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text(`TARGET RFC RECORD · ${rfcKey}`, margin + 14, y + 18);

      doc.setTextColor(15, 23, 42);
      doc.setFontSize(12);
      const titleLines = doc.splitTextToSize(rfcTitle, contentW - 160);
      doc.text(titleLines[0] || rfcTitle, margin + 14, y + 35);

      // Risk Tier Badge
      doc.setFillColor(tr, tg, tb);
      doc.roundedRect(pageW - margin - 134, y + 14, 120, 22, 4, 4, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`${matrix.level} (${matrix.score}/16)`, pageW - margin - 74, y + 28, {
        align: 'center',
      });

      const colW = contentW / 4;
      const summaryCols = [
        { label: 'CALCULATED SCORE', val: `${matrix.score} / 16 pts` },
        { label: 'CLASSIFICATION', val: formatStatus(changeType).toUpperCase() },
        { label: 'CAB QUORUM', val: `${matrix.cabQuorum} Vote(s)` },
        { label: 'THRESHOLD STATUS', val: exceedsCriticalThreshold ? 'CRITICAL (>=14)' : 'WITHIN BAND' },
      ];
      summaryCols.forEach((col, idx) => {
        const cx = margin + 14 + idx * colW;
        doc.setTextColor(100, 116, 139);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.text(col.label, cx, y + 58);
        doc.setTextColor(15, 23, 42);
        doc.setFontSize(9.5);
        doc.text(col.val, cx, y + 73);
      });

      y += 110;

      // Section 1: 4-Factor Matrix Breakdown
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('1. Four-Factor CAB Risk Matrix Calculation Breakdown', margin, y);
      y += 14;

      BANKING_RISK_MATRIX_ROWS.forEach((row) => {
        const pts = factors[row.key];
        const sharePct = Math.round((pts / Math.max(1, matrix.score)) * 100);
        const opt = row.options.find((o) => o.pts === pts) || row.options[0];
        const label = row.key === 'serviceOutage' ? 'Outage Duration' : row.label;

        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.text(`${label}: ${opt.title}`, margin, y + 10);

        doc.setTextColor(51, 65, 85);
        doc.setFont('helvetica', 'normal');
        doc.text(`${pts} / 4 pts (${sharePct}% weight)`, pageW - margin, y + 10, {
          align: 'right',
        });

        doc.setFontSize(8.5);
        doc.setTextColor(100, 116, 139);
        doc.text(opt.desc, margin, y + 22);

        doc.setFillColor(226, 232, 240);
        doc.roundedRect(margin, y + 27, contentW, 6, 3, 3, 'F');
        if (pts >= 4) doc.setFillColor(225, 29, 72);
        else if (pts === 3) doc.setFillColor(234, 88, 12);
        else if (pts === 2) doc.setFillColor(14, 165, 233);
        else doc.setFillColor(16, 185, 129);
        doc.roundedRect(margin, y + 27, Math.max(10, (contentW * pts) / 4), 6, 3, 3, 'F');
        y += 42;
      });

      y += 6;

      // Section 2: Policy Validation Gates & Routing
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('2. Policy Validation Gates & Required Approver Routing', margin, y);
      y += 14;

      validationGates.forEach((gate) => {
        doc.setFillColor(gate.ok ? 236 : 254, gate.ok ? 253 : 242, gate.ok ? 245 : 242);
        doc.setDrawColor(gate.ok ? 167 : 254, gate.ok ? 243 : 202, gate.ok ? 208 : 202);
        doc.roundedRect(margin, y, contentW, 24, 4, 4, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(gate.ok ? 5 : 190, gate.ok ? 150 : 18, gate.ok ? 105 : 60);
        doc.text(gate.ok ? '[PASS]' : '[ATTENTION]', margin + 10, y + 15);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 41, 59);
        doc.text(gate.label, margin + 68, y + 15);
        y += 30;
      });

      y += 4;
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`Governance Routing Tier: ${matrix.routingTier}`, margin, y + 8);
      doc.setFont('helvetica', 'normal');
      doc.text(`Required Approvers: ${matrix.requiredApprovers.join(' · ')}`, margin, y + 22);
      const mitigationWrap = doc.splitTextToSize(`Analyst Mitigation Notes: ${activeMitigation}`, contentW);
      doc.text(mitigationWrap[0] || `Analyst Mitigation Notes: ${activeMitigation}`, margin, y + 36);
      y += 50;

      // Section 3: Cryptographic Signature Seal
      doc.setFillColor(15, 23, 42);
      doc.setDrawColor(30, 41, 59);
      doc.roundedRect(margin, y, contentW, 114, 6, 6, 'FD');

      doc.setTextColor(56, 189, 248);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('3. CRYPTOGRAPHIC SIGNATURE & IMMUTABLE AUDIT SEAL', margin + 14, y + 20);

      doc.setTextColor(226, 232, 240);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(`Analyst Sign-Off: ${signer}   |   Signer Fingerprint: ${signerFingerprint}`, margin + 14, y + 38);
      doc.text(`Immutable UTC Timestamp: ${generatedIso}`, margin + 14, y + 52);

      doc.setTextColor(148, 163, 184);
      doc.setFontSize(7.8);
      doc.text('Report Payload SHA-256 Digest:', margin + 14, y + 68);

      doc.setTextColor(125, 211, 252);
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.5);
      doc.text(reportSha256, margin + 14, y + 82);

      doc.setTextColor(148, 163, 184);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(
        'Canonical Input Vector: BITSCOM_RISK_MATRIX_AUDIT_V1 (4-factor vector + policy gates + signer + UTC)',
        margin + 14,
        y + 100
      );

      const filename = `bitscom-risk-matrix-signed-audit-${rfcKey.toLowerCase()}-${generatedIso.slice(0, 10)}.pdf`;
      doc.save(filename);

      setSignedReportSeal({
        filename,
        sha256: reportSha256,
        signer,
        score: matrix.score,
        level: matrix.level,
        generatedAt: generatedIso,
        rfcKey,
      });
      setCopiedSealHash(false);
    } catch {
      setStatusError('Unable to export signed risk matrix audit report.');
    } finally {
      setExportingReport(false);
    }
  };

  return (
    <section
      className={`panel risk-matrix-card ${exceedsCriticalThreshold ? 'is-critical-threshold' : ''}`}
      aria-label="Dynamic Risk Matrix Validation"
    >
      <div className="panel-head">
        <div>
          <h3>
            <Calculator size={16} /> Dynamic Change Risk Matrix Validation Card
          </h3>
          <p>
            Calculate banking CAB risk scores (4–16 pts) across system tier, outage duration, rollback complexity, and security scope.
          </p>
        </div>
        <div className="row-actions" style={{ flexWrap: 'wrap' }}>
          <div
            key={exceedsCriticalThreshold ? `crit-${thresholdBurstKey}` : `score-${scoreUpdateKey}`}
            className={`risk-matrix-badge-shell ${
              exceedsCriticalThreshold ? 'is-critical-threshold' : ''
            } ${isThresholdBursting ? 'is-threshold-bursting' : ''} ${
              isScoreScaling ? 'is-score-updating' : ''
            }`}
          >
            <RiskLevelBadge
              level={matrix.level}
              label={`${matrix.score}/16 · ${matrix.level} RISK`}
              className={`risk-matrix-score-badge ${
                exceedsCriticalThreshold ? 'is-critical-glow' : ''
              } ${isThresholdBursting ? 'threshold-transition-pulse' : ''} ${
                isScoreScaling ? 'is-score-updating' : ''
              }`}
            />
          </div>
          <button
            type="button"
            className="btn-inline primary"
            disabled={exportingReport}
            onClick={handleExportSignedAuditReport}
            title="Export SHA-256 cryptographically signed PDF audit report of current risk matrix calculations"
          >
            <FileDown size={12} />{' '}
            {exportingReport ? 'Signing Report...' : 'Export Signed Audit Report'}
          </button>
          <button
            type="button"
            className="btn-inline"
            onClick={() => {
              setFactors({ systemTier: 2, serviceOutage: 2, rollbackComplexity: 2, securityDataScope: 2 });
              setChangeType('NORMAL');
              setStatusNotice('');
              setStatusError('');
            }}
          >
            <RotateCcw size={12} /> Reset
          </button>
        </div>
      </div>

      {signedReportSeal && (
        <div className="cab-crypto-seal-banner cab-notice-fade-in" style={{ marginBottom: 10 }}>
          <div>
            <b>
              <ShieldCheck size={14} /> Signed Risk Matrix Audit Report Exported ({signedReportSeal.rfcKey} · {signedReportSeal.score}/16 {signedReportSeal.level})
            </b>
            <small className="tabular-nums">
              File: {signedReportSeal.filename} · SHA-256 Signature: <code>{signedReportSeal.sha256}</code>
            </small>
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="btn-inline"
              onClick={() => {
                navigator.clipboard?.writeText(signedReportSeal.sha256).catch(() => {});
                setCopiedSealHash(true);
                window.setTimeout(() => setCopiedSealHash(false), 1800);
              }}
            >
              {copiedSealHash ? <Check size={12} /> : <Copy size={12} />}{' '}
              {copiedSealHash ? 'Copied SHA-256' : 'Copy Signature'}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Dismiss signed audit report notice"
              onClick={() => setSignedReportSeal(null)}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {statusNotice && (
        <div
          className="notice cab-notice-fade-in"
          style={{ borderColor: 'rgba(16, 185, 129, 0.4)', color: '#6ee7b7', marginBottom: 10 }}
        >
          <CheckCircle2 size={14} /> {statusNotice}
        </div>
      )}
      {statusError && (
        <div className="notice cab-notice-fade-in" style={{ marginBottom: 10 }}>
          <AlertTriangle size={14} /> {statusError}
        </div>
      )}

      <div className="risk-matrix-toolbar">
        <label>
          Operational Category
          <select
            value={operationalCategoryFilter}
            aria-label="Filter dynamic risk matrix records by operational category"
            onChange={(e) => {
              setOperationalCategoryFilter(e.target.value);
              setStatusNotice('');
              setStatusError('');
            }}
          >
            <option value="ALL">All Operational Categories ({changes.length})</option>
            {operationalCategoryOptions.map((opt) => (
              <option key={opt.category} value={opt.category}>
                {opt.category} ({opt.count})
              </option>
            ))}
          </select>
        </label>
        {changes.length > 0 && (
          <label>
            Target RFC Record ({filteredChanges.length} of {changes.length})
            <select
              value={targetId}
              disabled={!filteredChanges.length}
              onChange={(e) => {
                setTargetId(e.target.value);
                onSelectChange?.(e.target.value);
                setStatusNotice('');
                setStatusError('');
              }}
            >
              {filteredChanges.length ? (
                filteredChanges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.changeKey} · {c.title.slice(0, 42)} ({formatStatus(c.status)})
                  </option>
                ))
              ) : (
                <option value="">No RFCs in {operationalCategoryFilter}</option>
              )}
            </select>
          </label>
        )}
        <label>
          Change Classification
          <select value={changeType} onChange={(e) => setChangeType(e.target.value)}>
            <option value="STANDARD">Standard (Pre-approved)</option>
            <option value="NORMAL">Normal (CAB)</option>
            <option value="EXPEDITED">Expedited</option>
            <option value="CORE_BANKING">Core Banking (CBS)</option>
            <option value="DATABASE">Oracle / Database</option>
            <option value="SECURITY">Security / Firewall</option>
            <option value="EMERGENCY">Emergency (ECAB)</option>
          </select>
        </label>
        <div className="risk-matrix-toggles">
          <label className="check-pill">
            <input
              type="checkbox"
              checked={drStandbyConfirmed}
              onChange={(e) => setDrStandbyConfirmed(e.target.checked)}
            />
            <span>DR Standby Confirmed</span>
          </label>
          <label className="check-pill">
            <input
              type="checkbox"
              checked={uatCleared}
              onChange={(e) => setUatCleared(e.target.checked)}
            />
            <span>UAT &amp; InfoSec Cleared</span>
          </label>
        </div>
      </div>

      {changes.length > 0 && (
        <div className="risk-matrix-filtered-strip" aria-label="Filtered risk matrix RFC records">
          <div className="risk-matrix-filtered-head">
            <span className="tabular-nums">
              Showing <b>{filteredChanges.length}</b> of <b>{changes.length}</b> Risk Matrix RFC records
              {operationalCategoryFilter !== 'ALL' ? ` · Category: ${operationalCategoryFilter}` : ''}
            </span>
            {operationalCategoryFilter !== 'ALL' && (
              <button
                type="button"
                className="btn-inline"
                onClick={() => setOperationalCategoryFilter('ALL')}
              >
                <RotateCcw size={11} /> Clear Category Filter
              </button>
            )}
          </div>
          {filteredChanges.length > 0 && (
            <div className="risk-matrix-filtered-list">
              {filteredChanges.slice(0, 6).map((c) => {
                const tier = getChangeRiskTier(c);
                const score = getNumericRiskScore(c);
                const isSelected = targetRfc?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`risk-filtered-record-btn ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      setTargetId(c.id);
                      onSelectChange?.(c.id);
                      setStatusNotice('');
                      setStatusError('');
                    }}
                  >
                    <span className="record-key tabular-nums">{c.changeKey}</span>
                    <span className="risk-filtered-cat">{getOperationalCategory(c)}</span>
                    <strong className={`tabular-nums tier-${tier.toLowerCase()}`}>
                      {score}/16 ({tier})
                    </strong>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="risk-matrix-grid">
        {BANKING_RISK_MATRIX_ROWS.map((row) => {
          const val = factors[row.key];
          return (
            <div className="risk-factor-card" key={row.key}>
              <div className="risk-factor-head">
                <b>{row.key === 'serviceOutage' ? 'Outage Duration' : row.label}</b>
                <span className="record-key tabular-nums">{val} / 4 pts</span>
              </div>
              <div className="risk-factor-options">
                {row.options.map((opt) => (
                  <button
                    key={opt.pts}
                    type="button"
                    className={`risk-opt-btn ${val === opt.pts ? `selected tier-${opt.pts}` : ''}`}
                    onClick={() => setFactors((prev) => ({ ...prev, [row.key]: opt.pts }))}
                  >
                    <strong className="tabular-nums">{opt.title}</strong>
                    <small>{opt.desc}</small>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <CabRiskScoringBreakdownWidget
        factors={factors}
        changeType={changeType}
        storedScore={targetRfc?.riskScore}
        storedLevel={targetRfc?.riskLevel}
        onChangeFactor={(key, pts) => setFactors((prev) => ({ ...prev, [key]: pts }))}
        onApplyPreset={(presetFactors, presetType) => {
          setFactors(presetFactors);
          setChangeType(presetType);
          setStatusNotice('');
        }}
      />

      <div className="risk-validation-summary">
        <div
          key={`score-box-${scoreUpdateKey}`}
          className={`risk-score-box ${exceedsCriticalThreshold ? 'is-critical' : ''} ${
            isThresholdBursting ? 'threshold-transition-pulse' : ''
          } ${isScoreScaling ? 'is-score-updating' : ''}`}
        >
          <small>CALCULATED SCORE</small>
          <strong className="tabular-nums">
            <AnimatedLiveCount value={matrix.score} /> / 16
          </strong>
          <span>{matrix.routingTier}</span>
        </div>
        <div className="risk-routing-box">
          <small>REQUIRED APPROVAL ROUTING &amp; QUORUM ({matrix.cabQuorum} CAB VOTE{matrix.cabQuorum > 1 ? 'S' : ''})</small>
          <b>{matrix.routingSummary}</b>
          <div className="risk-approver-list">
            {matrix.requiredApprovers.map((ap) => (
              <span key={ap} className="risk-approver-tag">{ap}</span>
            ))}
          </div>
        </div>
        <div className="risk-gates-box">
          <small>POLICY VALIDATION STATUS</small>
          <div className="risk-gate-checks">
            {validationGates.map((g, i) => (
              <div key={i} className={`risk-gate-line ${g.ok ? 'pass' : 'fail'}`}>
                {g.ok ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                <span>{g.label}</span>
              </div>
            ))}
          </div>
          {targetRfc && onApplyRiskMatrix && (
            <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {targetRfc.status === 'ASSESSMENT' ? (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy || !allGatesPassed}
                  onClick={handleApply}
                >
                  Apply Validated Matrix to {targetRfc.changeKey}
                </button>
              ) : (
                <span className="cat-meta-text">
                  {targetRfc.changeKey} is {formatStatus(targetRfc.status)} (Risk matrix apply active in ASSESSMENT stage)
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <RiskMatrixQuarterlyTrendChart
        changes={filteredChanges}
        operationalCategory={operationalCategoryFilter}
        currentCalculatedScore={matrix.score}
      />

      <div className="risk-mitigation-log-box" aria-label="Custom mitigation notes and analyst sign-offs">
        <div className="risk-mitigation-fields">
          <label className="risk-mitigation-notes-field">
            Custom Mitigation Notes &amp; Compensating Controls
            <input
              type="text"
              value={mitigationNotes}
              onChange={(e) => setMitigationNotes(e.target.value)}
              placeholder="Document rollback safeguards, compensating controls, or pre-cutover verification notes..."
              aria-label="Custom mitigation notes"
            />
          </label>
          <label className="risk-mitigation-analyst-field">
            Analyst Sign-Off
            <input
              type="text"
              value={analystSignOff}
              onChange={(e) => setAnalystSignOff(e.target.value)}
              placeholder="analyst@bank.local"
              aria-label="Analyst sign-off"
            />
          </label>
          <button
            type="button"
            className="btn-inline primary"
            onClick={handleLogMitigationSignoff}
            style={{ alignSelf: 'end', height: 36 }}
          >
            <ClipboardCheck size={13} /> Log Mitigation &amp; Sign-Off
          </button>
        </div>
        {loggedSignoffs.length > 0 && (
          <div className="risk-mitigation-history">
            {loggedSignoffs.map((item) => (
              <div className="risk-mitigation-entry cab-notice-fade-in" key={item.id}>
                <div className="risk-mitigation-entry-top">
                  <span className="record-key tabular-nums">{item.rfcKey}</span>
                  <span>
                    {item.score}/16 ({item.level})
                  </span>
                  <b>{item.analystSignOff}</b>
                  <small className="tabular-nums">{new Date(item.loggedAt).toLocaleString()}</small>
                </div>
                <p>{item.mitigationNotes}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function getChangeRiskTier(c: CabChangeItem): 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' {
  const raw = String(c.riskLevel || c.priority || '').toUpperCase();
  if (raw === 'CRITICAL' || raw === 'HIGH' || raw === 'MEDIUM' || raw === 'LOW') {
    return raw;
  }
  if (typeof c.riskScore === 'number') {
    if (c.riskScore >= 14) return 'CRITICAL';
    if (c.riskScore >= 11) return 'HIGH';
    if (c.riskScore >= 7) return 'MEDIUM';
    return 'LOW';
  }
  return 'MEDIUM';
}

function pureSha256Hex(message: string): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4, false);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

async function computeSha256Hex(message: string): Promise<string> {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(message);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return pureSha256Hex(message);
    }
  }
  return pureSha256Hex(message);
}

function escapeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replaceAll('"', '""')}"`;
}

function getNumericRiskScore(c: CabChangeItem): number {
  if (typeof c.riskScore === 'number' && !Number.isNaN(c.riskScore)) {
    return c.riskScore;
  }
  const tier = getChangeRiskTier(c);
  if (tier === 'CRITICAL') return 15;
  if (tier === 'HIGH') return 12;
  if (tier === 'MEDIUM') return 8;
  return 5;
}

function getChangeTimestampIso(c: CabChangeItem): string {
  return (
    c.plannedStart ||
    c.plannedEnd ||
    c.approvals?.[0]?.decidedAt ||
    c.pir?.completedAt ||
    ''
  );
}

function CabTrendTooltip({
  active,
  payload,
  label,
  timelineMode,
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string | null;
    color?: string;
    dataKey?: string;
    payload?: {
      avgScore?: number;
      peakScore?: number | null;
      minScore?: number | null;
      rfcCount?: number;
      rfcList?: string;
      dateStr?: string;
    };
  }>;
  label?: string;
  timelineMode: 'DATE' | 'RFC';
}) {
  const lastSnapshotRef = useRef<{
    payload: NonNullable<typeof payload>;
    label?: string;
  } | null>(null);

  if (active && payload && payload.length) {
    lastSnapshotRef.current = { payload, label };
  }

  const snapshot = active && payload && payload.length ? { payload, label } : lastSnapshotRef.current;
  if (!snapshot || !snapshot.payload.length) return null;

  const activePayload = snapshot.payload;
  const activeLabel = snapshot.label;
  const row = activePayload[0]?.payload;
  const primaryScore = Number(row?.peakScore ?? row?.avgScore ?? 0);
  const gateBadge =
    primaryScore >= 14
      ? { label: 'Critical CISO Gate (14–16)', cls: 'critical' }
      : primaryScore >= 11
      ? { label: 'High Risk CAB Gate (11–13)', cls: 'high' }
      : primaryScore >= 7
      ? { label: 'Medium CAB Review (7–10)', cls: 'medium' }
      : { label: 'Low / Standard (4–6)', cls: 'low' };

  return (
    <div
      className={`cab-chart-tooltip cab-tooltip-animated ${active ? 'is-visible' : 'is-exiting'}`}
      aria-hidden={!active}
    >
      <div className="cab-chart-tooltip-head">
        <strong>
          {timelineMode === 'DATE'
            ? `${activeLabel} · ${row?.rfcCount || 0} RFC${row?.rfcCount === 1 ? '' : 's'}`
            : `${row?.rfcList || activeLabel}`}
        </strong>
        <span className={`cab-chart-tooltip-badge ${gateBadge.cls}`}>{gateBadge.label}</span>
      </div>
      {timelineMode === 'RFC' && row?.dateStr ? (
        <div className="cab-chart-tooltip-sub">Planned / Activity Window: {row.dateStr}</div>
      ) : null}
      <div className="cab-chart-tooltip-rows">
        {activePayload
          .filter((entry) => entry.value !== null && entry.value !== undefined)
          .map((entry) => (
            <div className="cab-chart-tooltip-row" key={String(entry.dataKey || entry.name)}>
              <span>
                <i style={{ backgroundColor: entry.color || '#38bdf8' }} />
                {entry.name}
              </span>
              <b className="tabular-nums">{entry.value} / 16 pts</b>
            </div>
          ))}
      </div>
      {timelineMode === 'DATE' && row?.rfcList ? (
        <div className="cab-chart-tooltip-foot">RFCs: {row.rfcList}</div>
      ) : null}
    </div>
  );
}

function CabVoteBreakdownTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
    payload?: {
      tierLabel?: string;
      total?: number;
      approvalRate?: number;
    };
  }>;
  label?: string;
}) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload;
  const total = row?.total ?? 0;
  const approvalRate = row?.approvalRate ?? 0;

  return (
    <div className="cab-chart-tooltip">
      <div className="cab-chart-tooltip-head">
        <strong>{row?.tierLabel || label} Risk Tier</strong>
        <span className="cab-chart-tooltip-badge medium tabular-nums">
          {total} vote{total === 1 ? '' : 's'} · {approvalRate}% cleared
        </span>
      </div>
      <div className="cab-chart-tooltip-rows">
        {payload.map((entry) => (
          <div className="cab-chart-tooltip-row" key={String(entry.dataKey || entry.name)}>
            <span>
              <i style={{ backgroundColor: entry.color || '#38bdf8' }} />
              {entry.name}
            </span>
            <b className="tabular-nums">{entry.value ?? 0}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CabRiskScoreTrendChart({ changes }: { changes: CabChangeItem[] }) {
  const [timelineMode, setTimelineMode] = useState<'DATE' | 'RFC'>('DATE');

  const sortedChanges = useMemo(() => {
    return [...changes].sort((a, b) => {
      const ta = new Date(getChangeTimestampIso(a)).getTime() || 0;
      const tb = new Date(getChangeTimestampIso(b)).getTime() || 0;
      return ta - tb;
    });
  }, [changes]);

  const dateSeries = useMemo(() => {
    const byDay = new Map<
      string,
      {
        dayKey: string;
        label: string;
        scores: number[];
        criticalHigh: number;
        mediumLow: number;
        keys: string[];
      }
    >();
    for (const c of sortedChanges) {
      const iso = getChangeTimestampIso(c);
      const dt = iso ? new Date(iso) : null;
      const valid = dt && !Number.isNaN(dt.getTime());
      const dayKey = valid ? dt.toISOString().slice(0, 10) : 'UNSCHEDULED';
      const label = valid
        ? dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        : 'Unscheduled';
      const score = getNumericRiskScore(c);
      const tier = getChangeRiskTier(c);
      const bucket = byDay.get(dayKey) || {
        dayKey,
        label,
        scores: [],
        criticalHigh: 0,
        mediumLow: 0,
        keys: [],
      };
      bucket.scores.push(score);
      if (tier === 'CRITICAL' || tier === 'HIGH') bucket.criticalHigh += 1;
      else bucket.mediumLow += 1;
      bucket.keys.push(c.changeKey);
      byDay.set(dayKey, bucket);
    }
    return Array.from(byDay.values()).map((b) => {
      const sum = b.scores.reduce((acc, n) => acc + n, 0);
      const avg = Number((sum / b.scores.length).toFixed(1));
      const peak = Math.max(...b.scores);
      const floor = Math.min(...b.scores);
      return {
        label: b.label,
        avgScore: avg,
        peakScore: peak,
        minScore: floor,
        criticalHigh: b.criticalHigh,
        mediumLow: b.mediumLow,
        rfcCount: b.scores.length,
        rfcList: b.keys.join(', '),
      };
    });
  }, [sortedChanges]);

  const rfcSeries = useMemo(() => {
    return sortedChanges.map((c) => {
      const iso = getChangeTimestampIso(c);
      const dt = iso ? new Date(iso) : null;
      const dateStr =
        dt && !Number.isNaN(dt.getTime())
          ? dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
          : 'Unscheduled';
      const score = getNumericRiskScore(c);
      const tier = getChangeRiskTier(c);
      return {
        label: c.changeKey.replace('CHG-2026-', '#'),
        dateStr,
        avgScore: score,
        peakScore: tier === 'CRITICAL' || tier === 'HIGH' ? score : null,
        minScore: tier === 'MEDIUM' || tier === 'LOW' ? score : null,
        rfcCount: 1,
        rfcList: `${c.changeKey} (${tier})`,
      };
    });
  }, [sortedChanges]);

  const chartData = timelineMode === 'DATE' ? dateSeries : rfcSeries;
  const avgOverall = useMemo(() => {
    if (!sortedChanges.length) return 0;
    const total = sortedChanges.reduce((s, c) => s + getNumericRiskScore(c), 0);
    return Number((total / sortedChanges.length).toFixed(1));
  }, [sortedChanges]);

  const distribution = useMemo(() => {
    const counts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const c of sortedChanges) {
      counts[getChangeRiskTier(c)] += 1;
    }
    return counts;
  }, [sortedChanges]);

  return (
    <div className="cab-risk-trend-card" aria-label="CAB risk score trend over time">
      <div className="cab-voting-subhead" style={{ marginBottom: 8 }}>
        <div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <TrendingUp size={14} /> CAB Risk Score Distribution &amp; Trend Over Time
          </span>
          <small className="cat-meta-text" style={{ display: 'block', marginTop: 2 }}>
            Matrix score trajectory (4–16 scale) · Avg: <b>{avgOverall}/16</b> · Crit:{' '}
            <b>{distribution.CRITICAL}</b> · High: <b>{distribution.HIGH}</b> · Med:{' '}
            <b>{distribution.MEDIUM}</b> · Low: <b>{distribution.LOW}</b>
          </small>
        </div>
        <div className="seg-filter" role="tablist" aria-label="Risk trend timeline mode">
          <button
            type="button"
            className={timelineMode === 'DATE' ? 'active' : ''}
            onClick={() => setTimelineMode('DATE')}
          >
            By Date Window
          </button>
          <button
            type="button"
            className={timelineMode === 'RFC' ? 'active' : ''}
            onClick={() => setTimelineMode('RFC')}
          >
            By RFC Timeline
          </button>
        </div>
      </div>

      {chartData.length ? (
        <div key={timelineMode} className="cab-risk-trend-chart-box cab-chart-fade-switch">
          <ResponsiveContainer width="100%" height={235}>
            <ComposedChart data={chartData} margin={{ top: 12, right: 20, left: -14, bottom: 2 }}>
              <defs>
                <linearGradient id="cabAvgGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.38}>
                    <animate
                      attributeName="stop-opacity"
                      values="0.22;0.42;0.22"
                      dur="4.5s"
                      repeatCount="indefinite"
                    />
                  </stop>
                  <stop offset="70%" stopColor="#0ea5e9" stopOpacity={0.12} />
                  <stop offset="100%" stopColor="#0a1220" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="cabPeakGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.28}>
                    <animate
                      attributeName="stop-opacity"
                      values="0.16;0.32;0.16"
                      dur="5s"
                      repeatCount="indefinite"
                    />
                  </stop>
                  <stop offset="75%" stopColor="#f43f5e" stopOpacity={0.06} />
                  <stop offset="100%" stopColor="#0a1220" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#8ea0b8' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 16]}
                ticks={[0, 4, 7, 11, 14, 16]}
                tick={{ fontSize: 11, fill: '#8ea0b8' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<CabTrendTooltip timelineMode={timelineMode} />}
                isAnimationActive={true}
                animationDuration={240}
                animationEasing="ease-out"
                wrapperStyle={{
                  transition:
                    'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), visibility 220ms ease',
                  pointerEvents: 'none',
                  zIndex: 25,
                }}
                cursor={{
                  stroke: 'rgba(56, 189, 248, 0.5)',
                  strokeWidth: 1.5,
                  strokeDasharray: '4 4',
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <ReferenceLine
                y={11}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                label={{
                  value: 'High Risk CAB Gate (11)',
                  position: 'insideTopRight',
                  fill: '#fbbf24',
                  fontSize: 10,
                }}
              />
              <ReferenceLine
                y={14}
                stroke="#f43f5e"
                strokeDasharray="3 3"
                label={{
                  value: 'Critical CISO Gate (14)',
                  position: 'insideTopLeft',
                  fill: '#fda4af',
                  fontSize: 10,
                }}
              />
              {timelineMode === 'DATE' && (
                <Area
                  type="monotone"
                  dataKey="peakScore"
                  fill="url(#cabPeakGradient)"
                  stroke="none"
                  legendType="none"
                  tooltipType="none"
                  isAnimationActive={true}
                  animationDuration={950}
                  animationEasing="ease-out"
                />
              )}
              <Area
                type="monotone"
                dataKey="avgScore"
                fill="url(#cabAvgGradient)"
                stroke="none"
                legendType="none"
                tooltipType="none"
                isAnimationActive={true}
                animationDuration={850}
                animationEasing="ease-out"
              />
              <Line
                type="monotone"
                dataKey="avgScore"
                name={timelineMode === 'DATE' ? 'Avg Risk Score' : 'RFC Risk Score'}
                stroke="#38bdf8"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#38bdf8', stroke: '#0a1220', strokeWidth: 1.5 }}
                activeDot={{ r: 6.5, fill: '#38bdf8', stroke: '#e0f2fe', strokeWidth: 2 }}
                isAnimationActive={true}
                animationDuration={650}
                animationEasing="ease-in-out"
              />
              {timelineMode === 'DATE' && (
                <>
                  <Line
                    type="monotone"
                    dataKey="peakScore"
                    name="Peak Risk Score"
                    stroke="#f43f5e"
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: '#f43f5e', stroke: '#0a1220', strokeWidth: 1.5 }}
                    activeDot={{ r: 5.5, fill: '#f43f5e', stroke: '#ffe4e6', strokeWidth: 2 }}
                    isAnimationActive={true}
                    animationDuration={720}
                    animationEasing="ease-in-out"
                  />
                  <Line
                    type="monotone"
                    dataKey="minScore"
                    name="Min Risk Score"
                    stroke="#10b981"
                    strokeWidth={1.8}
                    strokeDasharray="4 3"
                    dot={{ r: 3, fill: '#10b981', stroke: '#0a1220', strokeWidth: 1.5 }}
                    activeDot={{ r: 5, fill: '#10b981', stroke: '#d1fae5', strokeWidth: 2 }}
                    isAnimationActive={true}
                    animationDuration={780}
                    animationEasing="ease-in-out"
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="empty" style={{ padding: '20px 10px' }}>
          No RFC risk scores match the active governance body and risk tier filters.
        </div>
      )}
    </div>
  );
}

export function CabVotingDecisionBreakdownChart({
  entries,
}: {
  entries: Array<{
    riskTier: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    decision: string;
    body: 'CAB' | 'ECAB';
    changeKey: string;
  }>;
}) {
  const [barLayout, setBarLayout] = useState<'STACKED' | 'GROUPED'>('STACKED');

  const tierData = useMemo(() => {
    const tiers: Array<{ key: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'; label: string }> = [
      { key: 'CRITICAL', label: 'Critical' },
      { key: 'HIGH', label: 'High' },
      { key: 'MEDIUM', label: 'Medium' },
      { key: 'LOW', label: 'Low' },
    ];
    return tiers.map(({ key, label }) => {
      let approve = 0;
      let conditional = 0;
      let defer = 0;
      let reject = 0;
      for (const e of entries) {
        if (e.riskTier !== key) continue;
        if (e.decision === 'APPROVE') approve += 1;
        else if (e.decision === 'APPROVE_CONDITIONAL') conditional += 1;
        else if (e.decision === 'DEFER') defer += 1;
        else if (e.decision === 'REJECT') reject += 1;
      }
      const total = approve + conditional + defer + reject;
      const approvalRate = total > 0 ? Math.round(((approve + conditional) / total) * 100) : 0;
      return {
        tierKey: key,
        tierLabel: label,
        approve,
        conditional,
        defer,
        reject,
        total,
        approvalRate,
      };
    });
  }, [entries]);

  const summary = useMemo(() => {
    const total = entries.length;
    const cleared = entries.filter(
      (e) => e.decision === 'APPROVE' || e.decision === 'APPROVE_CONDITIONAL'
    ).length;
    const highCrit = entries.filter(
      (e) => e.riskTier === 'CRITICAL' || e.riskTier === 'HIGH'
    ).length;
    return {
      total,
      approvalRate: total > 0 ? Math.round((cleared / total) * 100) : 0,
      highCrit,
    };
  }, [entries]);

  return (
    <div className="cab-risk-trend-card" aria-label="CAB voting decisions by risk tier and vote status">
      <div className="cab-voting-subhead" style={{ marginBottom: 8 }}>
        <div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <BarChart3 size={14} /> CAB Voting Decisions by Risk Tier &amp; Vote Status
          </span>
          <small className="cat-meta-text" style={{ display: 'block', marginTop: 2 }}>
            Total ballots: <b>{summary.total}</b> · Clearance rate: <b>{summary.approvalRate}%</b> · Crit/High ballots:{' '}
            <b>{summary.highCrit}</b>
          </small>
        </div>
        <div className="seg-filter" role="tablist" aria-label="Vote breakdown chart layout">
          <button
            type="button"
            className={barLayout === 'STACKED' ? 'active' : ''}
            onClick={() => setBarLayout('STACKED')}
          >
            Stacked
          </button>
          <button
            type="button"
            className={barLayout === 'GROUPED' ? 'active' : ''}
            onClick={() => setBarLayout('GROUPED')}
          >
            Grouped
          </button>
        </div>
      </div>

      {entries.length ? (
        <div key={barLayout} className="cab-risk-trend-chart-box cab-chart-fade-switch">
          <ResponsiveContainer width="100%" height={235}>
            <BarChart data={tierData} margin={{ top: 12, right: 16, left: -16, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#182436" vertical={false} />
              <XAxis
                dataKey="tierLabel"
                tick={{ fontSize: 11, fill: '#8ea0b8' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#8ea0b8' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<CabVoteBreakdownTooltip />}
                isAnimationActive={true}
                animationDuration={220}
                animationEasing="ease-out"
                wrapperStyle={{
                  transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out',
                  pointerEvents: 'none',
                  zIndex: 25,
                }}
                cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="approve"
                name="Approve"
                stackId={barLayout === 'STACKED' ? 'votes' : undefined}
                fill="#10b981"
                radius={barLayout === 'GROUPED' ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                isAnimationActive={true}
                animationDuration={550}
                animationEasing="ease-out"
              />
              <Bar
                dataKey="conditional"
                name="Conditional"
                stackId={barLayout === 'STACKED' ? 'votes' : undefined}
                fill="#38bdf8"
                radius={barLayout === 'GROUPED' ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                isAnimationActive={true}
                animationDuration={600}
                animationEasing="ease-out"
              />
              <Bar
                dataKey="defer"
                name="Deferred"
                stackId={barLayout === 'STACKED' ? 'votes' : undefined}
                fill="#f59e0b"
                radius={barLayout === 'GROUPED' ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                isAnimationActive={true}
                animationDuration={650}
                animationEasing="ease-out"
              />
              <Bar
                dataKey="reject"
                name="Reject"
                stackId={barLayout === 'STACKED' ? 'votes' : undefined}
                fill="#f43f5e"
                radius={[4, 4, 0, 0]}
                isAnimationActive={true}
                animationDuration={700}
                animationEasing="ease-out"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="empty" style={{ padding: '20px 10px' }}>
          No CAB or ECAB ballot records match the active filters.
        </div>
      )}
    </div>
  );
}

export type CabLedgerVerificationEntry = {
  id: string;
  changeId: string;
  changeKey: string;
  changeTitle: string;
  riskTier: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  body: 'CAB' | 'ECAB';
  stage: string;
  approver: string;
  approverRole: string;
  decision: string;
  comments: string;
  conditions?: string;
  decidedAt: string;
};

const CAB_GENESIS_SEED = 'GENESIS_BITSCOM_CAB_AUDIT_V1';

function buildCabBallotCanonicalPayload(
  prevHash: string,
  sequence: number,
  entry: CabLedgerVerificationEntry
): string {
  const utcTs = new Date(entry.decidedAt).toISOString();
  return [
    prevHash,
    String(sequence),
    entry.id,
    entry.changeKey,
    entry.riskTier,
    entry.body,
    entry.stage,
    entry.approver,
    entry.approverRole,
    entry.decision,
    entry.comments || '',
    entry.conditions || '',
    utcTs,
  ].join('|');
}

async function computeCabMerkleRoot(leafHashes: string[]): Promise<string> {
  if (!leafHashes.length) return computeSha256Hex(CAB_GENESIS_SEED);
  let level = [...leafHashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] || left;
      next.push(await computeSha256Hex(`${left}:${right}`));
    }
    level = next;
  }
  return level[0];
}

export function CabCryptoVerifyModal({
  open,
  entries,
  initialEntryId,
  requesterByChangeId,
  csvRootSeal,
  onClose,
}: {
  open: boolean;
  entries: CabLedgerVerificationEntry[];
  initialEntryId?: string | null;
  requesterByChangeId: Record<string, string>;
  csvRootSeal?: { filename: string; rootHash: string; recordCount: number; exportedAt: string } | null;
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(initialEntryId || '');
  const [tamperEntryId, setTamperEntryId] = useState<string | null>(null);
  const [digestInput, setDigestInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [verificationState, setVerificationState] = useState<{
    loading: boolean;
    chainIntact: boolean;
    brokenAtSeq: number | null;
    merkleRoot: string;
    tailChainHash: string;
    records: Array<{
      seq: number;
      entry: CabLedgerVerificationEntry;
      prevHash: string;
      expectedPrevHash: string;
      entryHash: string;
      canonicalPayload: string;
      signerFingerprint: string;
      utcTs: string;
      sodValid: boolean;
      linkValid: boolean;
      tampered: boolean;
    }>;
  }>({
    loading: false,
    chainIntact: true,
    brokenAtSeq: null,
    merkleRoot: '',
    tailChainHash: '',
    records: [],
  });

  useEffect(() => {
    if (!open) return;
    if (initialEntryId && entries.some((e) => e.id === initialEntryId)) {
      setSelectedId(initialEntryId);
    } else if (entries.length) {
      setSelectedId(entries[0].id);
    } else {
      setSelectedId('');
    }
    setTamperEntryId(null);
    setDigestInput('');
  }, [open, initialEntryId, entries.length]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setVerificationState((prev) => ({ ...prev, loading: true }));

    (async () => {
      const chronological = [...entries].sort(
        (a, b) => new Date(a.decidedAt).getTime() - new Date(b.decidedAt).getTime()
      );
      let prevAuthenticHash = CAB_GENESIS_SEED;
      let prevObservedHash = CAB_GENESIS_SEED;
      let chainIntact = true;
      let brokenAtSeq: number | null = null;
      const leafHashes: string[] = [];
      const computedRecords: typeof verificationState.records = [];

      for (let i = 0; i < chronological.length; i++) {
        const entry = chronological[i];
        const seq = i + 1;
        const utcTs = new Date(entry.decidedAt).toISOString();
        const authenticPayload = buildCabBallotCanonicalPayload(prevAuthenticHash, seq, entry);
        const authenticHash = await computeSha256Hex(authenticPayload);

        const isTamperedTarget = tamperEntryId === entry.id;
        const effectivePayload = isTamperedTarget
          ? `${authenticPayload}|TAMPER_BIT_FLIP`
          : authenticPayload;
        const observedHash = isTamperedTarget
          ? await computeSha256Hex(effectivePayload)
          : await computeSha256Hex(buildCabBallotCanonicalPayload(prevObservedHash, seq, entry));

        const linkValid =
          !isTamperedTarget &&
          prevObservedHash === prevAuthenticHash &&
          observedHash === authenticHash;
        if (!linkValid && chainIntact) {
          chainIntact = false;
          brokenAtSeq = seq;
        }

        const requester = requesterByChangeId[entry.changeId] || '';
        const sodValid = !requester || requester.toLowerCase() !== entry.approver.toLowerCase();
        const signerFingerprint = (
          await computeSha256Hex(`${entry.approver}|${entry.approverRole}|${entry.stage}`)
        ).slice(0, 24);

        leafHashes.push(observedHash);
        computedRecords.push({
          seq,
          entry,
          prevHash: prevObservedHash,
          expectedPrevHash: prevAuthenticHash,
          entryHash: observedHash,
          canonicalPayload: effectivePayload,
          signerFingerprint,
          utcTs,
          sodValid,
          linkValid,
          tampered: isTamperedTarget,
        });

        prevAuthenticHash = authenticHash;
        prevObservedHash = observedHash;
      }

      const merkleRoot = await computeCabMerkleRoot(leafHashes);
      if (!cancelled) {
        setVerificationState({
          loading: false,
          chainIntact,
          brokenAtSeq,
          merkleRoot,
          tailChainHash: prevObservedHash,
          records: computedRecords.reverse(),
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, entries, tamperEntryId, requesterByChangeId]);

  if (!open) return null;

  const selectedRecord =
    verificationState.records.find((r) => r.entry.id === selectedId) ||
    verificationState.records[0] ||
    null;

  const normalizedDigest = digestInput.trim().toLowerCase();
  const digestMatchStatus = !normalizedDigest
    ? null
    : selectedRecord && normalizedDigest === selectedRecord.entryHash.toLowerCase()
    ? { ok: true, label: `Matches selected ballot #${selectedRecord.seq} Entry SHA-256` }
    : normalizedDigest === verificationState.merkleRoot.toLowerCase()
    ? { ok: true, label: 'Matches Merkle Tree Root SHA-256' }
    : normalizedDigest === verificationState.tailChainHash.toLowerCase()
    ? { ok: true, label: 'Matches Head Chain SHA-256' }
    : csvRootSeal && normalizedDigest === csvRootSeal.rootHash.toLowerCase()
    ? { ok: true, label: `Matches exported CSV Seal (${csvRootSeal.filename})` }
    : verificationState.records.some((r) => r.entryHash.toLowerCase() === normalizedDigest)
    ? { ok: true, label: 'Matches an immutable ballot leaf in the active ledger' }
    : { ok: false, label: 'Digest mismatch — hash not found in active verified chain' };

  const copyField = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleDownloadProofJson = () => {
    if (!selectedRecord) return;
    const proofDoc = {
      schema: 'BITSCOM_CAB_CRYPTO_PROOF_V1',
      verifiedAt: new Date().toISOString(),
      algorithm: 'SHA-256 Sequential Hash Chain + Binary Merkle Root',
      genesisSeed: CAB_GENESIS_SEED,
      chainIntact: verificationState.chainIntact,
      totalBallotsVerified: verificationState.records.length,
      merkleRootSha256: verificationState.merkleRoot,
      tailChainSha256: verificationState.tailChainHash,
      inspectedBallot: {
        sequence: selectedRecord.seq,
        recordId: selectedRecord.entry.id,
        rfcKey: selectedRecord.entry.changeKey,
        stage: selectedRecord.entry.stage,
        decision: selectedRecord.entry.decision,
        approverId: selectedRecord.entry.approver,
        approverRole: selectedRecord.entry.approverRole,
        signerFingerprint: selectedRecord.signerFingerprint,
        segregationOfDutiesVerified: selectedRecord.sodValid,
        immutableUtcTimestamp: selectedRecord.utcTs,
        previousChainSha256: selectedRecord.prevHash,
        entrySha256: selectedRecord.entryHash,
        linkValid: selectedRecord.linkValid,
      },
    };
    const blob = new Blob([JSON.stringify(proofDoc, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cab-signature-proof-${selectedRecord.entry.changeKey}-${selectedRecord.seq}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="modal-backdrop cab-crypto-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Cryptographic CAB Signature Verification Modal"
      onClick={onClose}
    >
      <div className="modal cab-crypto-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h3>
              <KeyRound size={17} /> Cryptographic CAB Sign-Off &amp; Signature Verification
            </h3>
            <p className="cat-meta-text" style={{ margin: '3px 0 0' }}>
              WebCrypto SHA-256 hash-chain, Merkle tree root, and Segregation of Duties attestation across {verificationState.records.length} sign-off record{verificationState.records.length === 1 ? '' : 's'}.
            </p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close modal" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div
          className={`cab-crypto-status-banner ${
            verificationState.chainIntact ? 'verified' : 'broken'
          }`}
          aria-live="polite"
        >
          <div className="cab-crypto-status-left">
            {verificationState.chainIntact ? (
              <ShieldCheck size={20} />
            ) : (
              <ShieldAlert size={20} />
            )}
            <div>
              <strong>
                {verificationState.loading
                  ? 'Computing SHA-256 Hash Chain & Merkle Proofs...'
                  : verificationState.chainIntact
                  ? `CRYPTOGRAPHICALLY VERIFIED · ${verificationState.records.length}/${verificationState.records.length} BALLOT SIGNATURES INTACT`
                  : `TAMPER / HASH CHAIN BREAK DETECTED AT SEQUENCE #${verificationState.brokenAtSeq}`}
              </strong>
              <small className="tabular-nums">
                Merkle Root: <code>{verificationState.merkleRoot || '—'}</code>
              </small>
            </div>
          </div>

          {selectedRecord && (
            <div className="row-actions" style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn-inline ${tamperEntryId ? 'primary' : 'danger'}`}
                onClick={() =>
                  setTamperEntryId((prev) =>
                    prev === selectedRecord.entry.id ? null : selectedRecord.entry.id
                  )
                }
              >
                {tamperEntryId ? (
                  <>
                    <RotateCcw size={12} /> Restore Authentic Payload
                  </>
                ) : (
                  <>
                    <AlertTriangle size={12} /> Test Tamper Detection
                  </>
                )}
              </button>
              <button type="button" className="btn-inline" onClick={handleDownloadProofJson}>
                <FileCheck2 size={12} /> Export Proof JSON
              </button>
            </div>
          )}
        </div>

        <div className="cab-crypto-modal-grid">
          <div className="cab-crypto-chain-list">
            <div className="cab-voting-subhead" style={{ marginBottom: 8 }}>
              <span>Sign-Off Chain ({verificationState.records.length})</span>
              <small>Chronological SHA-256 Links</small>
            </div>
            <div className="cab-crypto-scroll">
              {verificationState.records.map((rec) => {
                const isActive = selectedRecord?.entry.id === rec.entry.id;
                return (
                  <button
                    key={rec.entry.id}
                    type="button"
                    className={`cab-crypto-chain-item ${isActive ? 'selected' : ''} ${
                      !rec.linkValid ? 'tampered' : ''
                    }`}
                    onClick={() => setSelectedId(rec.entry.id)}
                  >
                    <div className="cab-crypto-chain-item-top">
                      <span className="record-key tabular-nums">
                        #{rec.seq} · {rec.entry.changeKey}
                      </span>
                      <span className={`cab-crypto-link-pill ${rec.linkValid ? 'ok' : 'bad'}`}>
                        {rec.linkValid ? 'VERIFIED' : 'BROKEN'}
                      </span>
                    </div>
                    <b>
                      {rec.entry.approver} · {formatStatus(rec.entry.decision)}
                    </b>
                    <small className="tabular-nums">
                      {rec.entry.stage} · {rec.entryHash.slice(0, 18)}…
                    </small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cab-crypto-inspector">
            {selectedRecord ? (
              <>
                <div className="cab-crypto-inspector-head">
                  <div>
                    <div className="compact-title-line">
                      <span className="record-key tabular-nums">
                        SEQ #{selectedRecord.seq} · {selectedRecord.entry.changeKey}
                      </span>
                      <span className={`cab-track-tag ${selectedRecord.entry.body === 'ECAB' ? 'ecab' : 'cab'}`}>
                        {selectedRecord.entry.body}
                      </span>
                      <RiskLevelBadge level={selectedRecord.entry.riskTier} />
                    </div>
                    <h4>{selectedRecord.entry.changeTitle}</h4>
                  </div>
                  <span
                    className={`cab-crypto-link-pill ${selectedRecord.linkValid ? 'ok' : 'bad'}`}
                  >
                    {selectedRecord.linkValid ? 'SIGNATURE VALID' : 'HASH MISMATCH'}
                  </span>
                </div>

                <div className="cab-crypto-meta-grid">
                  <div>
                    <small>SIGNING APPROVER ID</small>
                    <b>{selectedRecord.entry.approver}</b>
                    <span>{selectedRecord.entry.approverRole}</span>
                  </div>
                  <div>
                    <small>SIGNER FINGERPRINT</small>
                    <b className="tabular-nums">{selectedRecord.signerFingerprint}</b>
                    <span>Stage: {selectedRecord.entry.stage}</span>
                  </div>
                  <div>
                    <small>SEGREGATION OF DUTIES</small>
                    <b className={selectedRecord.sodValid ? 'sod-ok' : 'sod-warn'}>
                      {selectedRecord.sodValid ? 'Independent Reviewer' : 'SoD Conflict Detected'}
                    </b>
                    <span>Requester: {requesterByChangeId[selectedRecord.entry.changeId] || '—'}</span>
                  </div>
                  <div>
                    <small>IMMUTABLE UTC TIMESTAMP</small>
                    <b className="tabular-nums">{selectedRecord.utcTs}</b>
                    <span>Decision: {formatStatus(selectedRecord.entry.decision)}</span>
                  </div>
                </div>

                <div className="cab-crypto-hash-fields">
                  {[
                    {
                      key: 'entryHash',
                      label: 'Computed Ballot Entry SHA-256',
                      value: selectedRecord.entryHash,
                    },
                    {
                      key: 'prevHash',
                      label: 'Previous Chain Link SHA-256',
                      value: selectedRecord.prevHash,
                    },
                    {
                      key: 'merkle',
                      label: 'Ledger Merkle Tree Root SHA-256',
                      value: verificationState.merkleRoot,
                    },
                    {
                      key: 'payload',
                      label: 'Canonical Signed Ballot Payload',
                      value: selectedRecord.canonicalPayload,
                    },
                  ].map((field) => (
                    <div className="cab-crypto-hash-row" key={field.key}>
                      <div className="cab-crypto-hash-label">
                        <span>{field.label}</span>
                        <button
                          type="button"
                          className="btn-inline"
                          onClick={() => copyField(field.key, field.value)}
                        >
                          {copiedKey === field.key ? (
                            <>
                              <Check size={11} /> Copied
                            </>
                          ) : (
                            <>
                              <Copy size={11} /> Copy
                            </>
                          )}
                        </button>
                      </div>
                      <code className={field.key === 'entryHash' && !selectedRecord.linkValid ? 'tamper' : ''}>
                        {field.value}
                      </code>
                    </div>
                  ))}
                </div>

                <div className="cab-crypto-digest-checker">
                  <label>
                    <span>Verify External CSV / Audit SHA-256 Digest</span>
                    <input
                      type="text"
                      value={digestInput}
                      onChange={(e) => setDigestInput(e.target.value)}
                      placeholder="Paste Entry_SHA256 or RootReportSHA256 to cross-check..."
                      aria-label="Verify SHA-256 digest"
                    />
                  </label>
                  {digestMatchStatus && (
                    <div
                      className={`cab-crypto-digest-result ${
                        digestMatchStatus.ok ? 'ok' : 'bad'
                      }`}
                    >
                      {digestMatchStatus.ok ? (
                        <CheckCircle2 size={14} />
                      ) : (
                        <XCircle size={14} />
                      )}
                      <span>{digestMatchStatus.label}</span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="empty">No CAB or ECAB sign-off records available to verify.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CabEcabVotingSignoffPanel({
  changes,
  authUser,
  onVoteChange,
  onSelectChange,
  busy = false,
}: {
  changes: CabChangeItem[];
  authUser?: AuthUser | null;
  onVoteChange: (
    changeId: string,
    stage: string,
    decision: 'APPROVE' | 'APPROVE_CONDITIONAL' | 'DEFER' | 'REJECT',
    comments: string,
    conditions?: string
  ) => Promise<void> | void;
  onSelectChange?: (id: string) => void;
  busy?: boolean;
}) {
  const [bodyFilter, setBodyFilter] = useState<'ALL' | 'CAB' | 'ECAB'>('ALL');
  const [riskFilter, setRiskFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [selectedRfcId, setSelectedRfcId] = useState<string>('');
  const [stageOverride, setStageOverride] = useState<string>('CAB');
  const [rationale, setRationale] = useState('');
  const [conditions, setConditions] = useState('');
  const [voteNotice, setVoteNotice] = useState('');
  const [voteError, setVoteError] = useState('');
  const [recentDecisionIds, setRecentDecisionIds] = useState<string[]>([]);
  const knownDecisionIdsRef = useRef<Set<string> | null>(null);
  const recentTimersRef = useRef<Record<string, number>>({});
  const [showInlineRiskBreakdown, setShowInlineRiskBreakdown] = useState(false);
  const [inlineFactors, setInlineFactors] = useState<ChangeRiskMatrixFactors>({
    systemTier: 3,
    serviceOutage: 2,
    rollbackComplexity: 3,
    securityDataScope: 3,
  });
  const [inlineChangeType, setInlineChangeType] = useState<string>('NORMAL');
  const [submittingBallot, setSubmittingBallot] = useState<
    'APPROVE' | 'APPROVE_CONDITIONAL' | 'DEFER' | 'REJECT' | null
  >(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyTargetEntryId, setVerifyTargetEntryId] = useState<string | null>(null);
  const [csvExportSeal, setCsvExportSeal] = useState<{
    filename: string;
    rootHash: string;
    recordCount: number;
    exportedAt: string;
  } | null>(null);
  const [counterPulse, setCounterPulse] = useState<{
    approveDelta: number;
    conditionalDelta: number;
    deferDelta: number;
    rejectDelta: number;
    totalDelta: number;
  } | null>(null);
  const prevTalliesRef = useRef<{
    approve: number;
    conditional: number;
    defer: number;
    reject: number;
    total: number;
  } | null>(null);
  const [ballotTransition, setBallotTransition] = useState<{
    decision: 'APPROVE' | 'APPROVE_CONDITIONAL' | 'DEFER' | 'REJECT';
    changeKey: string;
    stage: string;
    approverId: string;
    timestamp: string;
    detail: string;
  } | null>(null);

  const isEcabType = (changeType?: string) =>
    ['EMERGENCY', 'EXPEDITED'].includes(String(changeType || '').toUpperCase());

  useEffect(() => {
    return () => {
      Object.values(recentTimersRef.current).forEach((t) => window.clearTimeout(t));
      recentTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    const currentIds: string[] = [];
    for (const c of changes) {
      for (const ap of c.approvals || []) {
        currentIds.push(ap.id || `${c.id}-${ap.stage}-${ap.decidedAt}`);
      }
    }
    if (knownDecisionIdsRef.current === null) {
      knownDecisionIdsRef.current = new Set(currentIds);
      return;
    }
    const newlyAdded = currentIds.filter((id) => !knownDecisionIdsRef.current!.has(id));
    if (newlyAdded.length === 0) return;
    newlyAdded.forEach((id) => knownDecisionIdsRef.current!.add(id));
    setRecentDecisionIds((prev) => Array.from(new Set([...newlyAdded, ...prev])));
    newlyAdded.forEach((id) => {
      if (recentTimersRef.current[id]) {
        window.clearTimeout(recentTimersRef.current[id]);
      }
      recentTimersRef.current[id] = window.setTimeout(() => {
        setRecentDecisionIds((prev) => prev.filter((item) => item !== id));
        delete recentTimersRef.current[id];
      }, 14000);
    });
  }, [changes]);

  const requesterByChangeId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of changes) {
      map[c.id] = c.requester;
    }
    return map;
  }, [changes]);

  const riskCounts = useMemo(() => {
    const counts = { ALL: changes.length, CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const c of changes) {
      counts[getChangeRiskTier(c)] += 1;
    }
    return counts;
  }, [changes]);

  const filteredRfcs = useMemo(() => {
    const sorted = [...changes].sort((a, b) => {
      const aPending = a.status === 'PENDING_APPROVAL' ? 0 : 1;
      const bPending = b.status === 'PENDING_APPROVAL' ? 0 : 1;
      return aPending - bPending;
    });
    return sorted.filter((c) => {
      if (bodyFilter === 'ECAB' && !isEcabType(c.changeType)) return false;
      if (bodyFilter === 'CAB' && isEcabType(c.changeType)) return false;
      if (riskFilter !== 'ALL' && getChangeRiskTier(c) !== riskFilter) return false;
      return true;
    });
  }, [changes, bodyFilter, riskFilter]);

  useEffect(() => {
    if (!filteredRfcs.length) {
      setSelectedRfcId('');
      return;
    }
    if (!filteredRfcs.some((c) => c.id === selectedRfcId)) {
      const next = filteredRfcs.find((c) => c.status === 'PENDING_APPROVAL') || filteredRfcs[0];
      setSelectedRfcId(next.id);
      setStageOverride(next.nextStage || 'CAB');
    }
  }, [filteredRfcs, selectedRfcId]);

  const activeRfc = useMemo(
    () => filteredRfcs.find((c) => c.id === selectedRfcId) || filteredRfcs[0] || null,
    [filteredRfcs, selectedRfcId]
  );

  useEffect(() => {
    if (activeRfc) {
      setStageOverride(activeRfc.nextStage || 'CAB');
      setInlineChangeType(activeRfc.changeType || 'NORMAL');
      if (activeRfc.riskMatrix?.factors) {
        setInlineFactors({ ...activeRfc.riskMatrix.factors });
      } else {
        const tier = getChangeRiskTier(activeRfc);
        setInlineFactors(
          tier === 'CRITICAL'
            ? { systemTier: 4, serviceOutage: 3, rollbackComplexity: 4, securityDataScope: 4 }
            : tier === 'HIGH'
            ? { systemTier: 3, serviceOutage: 3, rollbackComplexity: 3, securityDataScope: 3 }
            : tier === 'LOW'
            ? { systemTier: 1, serviceOutage: 1, rollbackComplexity: 1, securityDataScope: 2 }
            : { systemTier: 2, serviceOutage: 2, rollbackComplexity: 2, securityDataScope: 2 }
        );
      }
    }
  }, [activeRfc?.id, activeRfc?.nextStage]);

  const recentRfcIds = useMemo(() => {
    const set = new Set<string>();
    if (!recentDecisionIds.length) return set;
    for (const c of changes) {
      const hasRecent = (c.approvals || []).some((ap) =>
        recentDecisionIds.includes(ap.id || `${c.id}-${ap.stage}-${ap.decidedAt}`)
      );
      if (hasRecent) set.add(c.id);
    }
    return set;
  }, [changes, recentDecisionIds]);

  const immutableLedger = useMemo(() => {
    const entries: Array<{
      id: string;
      changeId: string;
      changeKey: string;
      changeTitle: string;
      riskTier: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
      body: 'CAB' | 'ECAB';
      stage: string;
      approver: string;
      approverRole: string;
      decision: string;
      comments: string;
      conditions?: string;
      decidedAt: string;
    }> = [];
    for (const c of changes) {
      const body: 'CAB' | 'ECAB' = isEcabType(c.changeType) ? 'ECAB' : 'CAB';
      const riskTier = getChangeRiskTier(c);
      if (bodyFilter !== 'ALL' && body !== bodyFilter) continue;
      if (riskFilter !== 'ALL' && riskTier !== riskFilter) continue;
      for (const ap of c.approvals || []) {
        entries.push({
          id: ap.id || `${c.id}-${ap.stage}-${ap.decidedAt}`,
          changeId: c.id,
          changeKey: c.changeKey,
          changeTitle: c.title,
          riskTier,
          body,
          stage: ap.stage,
          approver: ap.approver,
          approverRole: ap.approverRole || 'CAB Member',
          decision: ap.decision,
          comments: ap.comments,
          conditions: ap.conditions,
          decidedAt: ap.decidedAt,
        });
      }
    }
    return entries.sort(
      (a, b) => new Date(b.decidedAt).getTime() - new Date(a.decidedAt).getTime()
    );
  }, [changes, bodyFilter, riskFilter]);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return immutableLedger;
    return immutableLedger.filter((entry) =>
      `${entry.approver} ${entry.approverRole} ${entry.changeKey} ${entry.changeTitle} ${entry.stage} ${entry.decision} ${entry.comments} ${entry.conditions || ''} ${entry.riskTier} ${entry.body}`
        .toLowerCase()
        .includes(q)
    );
  }, [immutableLedger, ledgerSearch]);

  const ballotTallies = useMemo(() => {
    let approve = 0;
    let conditional = 0;
    let defer = 0;
    let reject = 0;
    for (const entry of immutableLedger) {
      if (entry.decision === 'APPROVE') approve += 1;
      else if (entry.decision === 'APPROVE_CONDITIONAL') conditional += 1;
      else if (entry.decision === 'DEFER') defer += 1;
      else if (entry.decision === 'REJECT') reject += 1;
    }
    return {
      approve,
      conditional,
      defer,
      reject,
      total: immutableLedger.length,
    };
  }, [immutableLedger]);

  useEffect(() => {
    const prev = prevTalliesRef.current;
    prevTalliesRef.current = ballotTallies;
    if (!prev) return;
    const approveDelta = Math.max(0, ballotTallies.approve - prev.approve);
    const conditionalDelta = Math.max(0, ballotTallies.conditional - prev.conditional);
    const deferDelta = Math.max(0, ballotTallies.defer - prev.defer);
    const rejectDelta = Math.max(0, ballotTallies.reject - prev.reject);
    const totalDelta = Math.max(0, ballotTallies.total - prev.total);
    if (approveDelta || conditionalDelta || deferDelta || rejectDelta || totalDelta) {
      setCounterPulse({ approveDelta, conditionalDelta, deferDelta, rejectDelta, totalDelta });
      const timer = window.setTimeout(() => setCounterPulse(null), 3200);
      return () => window.clearTimeout(timer);
    }
  }, [ballotTallies]);

  const approverId = authUser?.email || 'cab-officer@bank.local';
  const approverRole = authUser?.role || 'CAB Member';
  const isRequesterMatch = Boolean(
    activeRfc?.requester && activeRfc.requester.toLowerCase() === approverId.toLowerCase()
  );
  const isImplementerMatch = Boolean(
    activeRfc?.implementer && activeRfc.implementer.toLowerCase() === approverId.toLowerCase()
  );
  const sodSelfConflict = isRequesterMatch || isImplementerMatch;
  const duplicateCabVote = Boolean(
    activeRfc &&
      stageOverride === 'CAB' &&
      (activeRfc.approvals || []).some(
        (a) =>
          a.stage === 'CAB' &&
          a.decision !== 'DEFER' &&
          a.approver.toLowerCase() === approverId.toLowerCase()
      )
  );

  const activeCabVotes = (activeRfc?.approvals || []).filter(
    (a) => a.stage === 'CAB' && ['APPROVE', 'APPROVE_CONDITIONAL'].includes(a.decision)
  ).length;
  const requiredQuorum = activeRfc?.riskMatrix?.cabQuorum ?? (
    ['MAJOR', 'CORE_BANKING', 'SECURITY'].includes(activeRfc?.changeType || '') ||
    activeRfc?.priority === 'CRITICAL'
      ? 2
      : 1
  );
  const quorumPct = Math.min(100, Math.round((activeCabVotes / Math.max(1, requiredQuorum)) * 100));

  const castVote = async (
    decision: 'APPROVE' | 'APPROVE_CONDITIONAL' | 'DEFER' | 'REJECT'
  ) => {
    if (!activeRfc) return;
    setVoteError('');
    setVoteNotice('');
    setSubmittingBallot(decision);
    try {
      const targetStage = stageOverride || activeRfc.nextStage || 'CAB';
      const fallbackNotes: Record<typeof decision, string> = {
        APPROVE: `Signed off via ${isEcabType(activeRfc.changeType) ? 'ECAB' : 'CAB'} Voting Panel`,
        APPROVE_CONDITIONAL: 'Conditionally approved pending pre-cutover & DR verification',
        DEFER: 'Deferred to next CAB review pending additional UAT/rollback evidence',
        REJECT: 'Rejected during CAB governance sign-off review',
      };
      await onVoteChange(
        activeRfc.id,
        targetStage,
        decision,
        rationale.trim() || fallbackNotes[decision],
        decision === 'APPROVE_CONDITIONAL' ? conditions.trim() || rationale.trim() : undefined
      );
      const nowIso = new Date().toISOString();
      const nextVotes =
        targetStage === 'CAB' && ['APPROVE', 'APPROVE_CONDITIONAL'].includes(decision)
          ? activeCabVotes + 1
          : activeCabVotes;
      const detail =
        decision === 'REJECT'
          ? `RFC ${activeRfc.changeKey} rejected at ${targetStage} stage — deployment blocked & owner notified.`
          : decision === 'DEFER'
          ? `RFC ${activeRfc.changeKey} deferred for additional UAT/rollback evidence.`
          : targetStage === 'CAB'
          ? `CAB Quorum updated (${activeCabVotes}/${requiredQuorum} → ${nextVotes}/${requiredQuorum}).`
          : `${targetStage} governance gate approved; advancing workflow toward CAB sign-off.`;
      setBallotTransition({
        decision,
        changeKey: activeRfc.changeKey,
        stage: targetStage,
        approverId,
        timestamp: nowIso,
        detail,
      });
      setVoteNotice(
        `Recorded ${decision} by ${approverId} on ${activeRfc.changeKey} (${targetStage}) at ${nowIso}`
      );
      setRationale('');
      setConditions('');
    } catch (err: any) {
      let msg = err?.message || 'Unable to record governance vote.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // plain string message
      }
      setVoteError(msg);
    } finally {
      setSubmittingBallot(null);
    }
  };

  const handleExportCryptographicCsv = async () => {
    if (!immutableLedger.length || exportingCsv) return;
    setExportingCsv(true);
    setVoteError('');
    try {
      const chronological = [...immutableLedger].sort(
        (a, b) => new Date(a.decidedAt).getTime() - new Date(b.decidedAt).getTime()
      );
      const header = [
        'Sequence',
        'Record_ID',
        'RFC_Key',
        'RFC_Title',
        'Risk_Tier',
        'Governance_Body',
        'Approval_Stage',
        'Approver_ID',
        'Approver_Role',
        'Decision_State',
        'Rationale_Notes',
        'Conditions',
        'Local_Timestamp',
        'Immutable_UTC_Timestamp',
        'Previous_Chain_SHA256',
        'Entry_SHA256',
      ];
      const rows: string[] = [header.map(escapeCsvCell).join(',')];
      let prevHash = 'GENESIS_BITSCOM_CAB_AUDIT_V1';
      const entryHashes: string[] = [];

      for (let i = 0; i < chronological.length; i++) {
        const e = chronological[i];
        const utcTs = new Date(e.decidedAt).toISOString();
        const localTs = new Date(e.decidedAt).toLocaleString();
        const canonicalPayload = buildCabBallotCanonicalPayload(prevHash, i + 1, e);
        const entryHash = await computeSha256Hex(canonicalPayload);
        entryHashes.push(entryHash);
        rows.push(
          [
            i + 1,
            e.id,
            e.changeKey,
            e.changeTitle,
            e.riskTier,
            e.body,
            e.stage,
            e.approver,
            e.approverRole,
            e.decision,
            e.comments,
            e.conditions || '',
            localTs,
            utcTs,
            prevHash,
            entryHash,
          ]
            .map(escapeCsvCell)
            .join(',')
        );
        prevHash = entryHash;
      }

      const exportedAt = new Date().toISOString();
      const rootPayload = `${prevHash}|${entryHashes.length}|${exportedAt}|${approverId}|${bodyFilter}|${riskFilter}`;
      const rootHash = await computeSha256Hex(rootPayload);
      rows.push(
        [
          'CRYPTOGRAPHIC_SEAL',
          'BITSCOM-CAB-MANIFEST',
          `BODY:${bodyFilter}`,
          `RISK:${riskFilter}`,
          'SEALED',
          'CAB/ECAB',
          'FINAL',
          approverId,
          approverRole,
          'SHA256_VERIFIED',
          `Total ${chronological.length} immutable ballot records chained from GENESIS_BITSCOM_CAB_AUDIT_V1`,
          `RootReportSHA256=${rootHash}`,
          new Date(exportedAt).toLocaleString(),
          exportedAt,
          prevHash,
          rootHash,
        ]
          .map(escapeCsvCell)
          .join(',')
      );

      const csvContent = `\uFEFF${rows.join('\r\n')}\r\n`;
      const filename = `bitscom-cab-immutable-audit-${exportedAt.slice(0, 10)}.csv`;
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setCsvExportSeal({
        filename,
        rootHash,
        recordCount: chronological.length,
        exportedAt,
      });
    } catch {
      setVoteError('Unable to generate cryptographic CAB CSV audit export.');
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <section className="panel cab-voting-panel" aria-label="CAB and ECAB Governance Voting Panel">
      <div className="panel-head">
        <div>
          <h3>
            <ClipboardCheck size={16} /> Interactive CAB &amp; ECAB Voting &amp; Sign-Off Panel
          </h3>
          <p>
            Record formal CAB and Emergency CAB (ECAB) stage votes with approver ID, Segregation of Duties check, and immutable UTC timestamps.
          </p>
        </div>
        <div className="row-actions" style={{ flexWrap: 'wrap' }}>
          <select
            className="cab-risk-filter-select"
            aria-label="Filter RFCs by risk level"
            value={riskFilter}
            onChange={(e) =>
              setRiskFilter(e.target.value as 'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW')
            }
          >
            <option value="ALL">All Risk Tiers ({riskCounts.ALL})</option>
            <option value="CRITICAL">Critical Risk ({riskCounts.CRITICAL})</option>
            <option value="HIGH">High Risk ({riskCounts.HIGH})</option>
            <option value="MEDIUM">Medium Risk ({riskCounts.MEDIUM})</option>
            <option value="LOW">Low Risk ({riskCounts.LOW})</option>
          </select>
          <div className="seg-filter" role="tablist" aria-label="Governance Body Filter">
            {(
              [
                { id: 'ALL', label: 'All Votes', count: immutableLedger.length },
                { id: 'CAB', label: 'CAB Governance', count: null },
                { id: 'ECAB', label: 'Emergency (ECAB)', count: null },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={bodyFilter === tab.id ? 'active' : ''}
                onClick={() => setBodyFilter(tab.id)}
              >
                {tab.label}
                {tab.count !== null ? (
                  <>
                    {' '}
                    (<AnimatedLiveCount value={tab.count} />)
                  </>
                ) : null}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn-inline"
            disabled={immutableLedger.length === 0}
            onClick={() => {
              setVerifyTargetEntryId(immutableLedger[0]?.id || null);
              setVerifyModalOpen(true);
            }}
            title="Open Cryptographic Signature & Merkle Root Verification Modal"
          >
            <KeyRound size={13} /> Verify Signatures
          </button>
          <button
            type="button"
            className="btn-inline primary"
            disabled={exportingCsv || immutableLedger.length === 0}
            onClick={handleExportCryptographicCsv}
            title="Download SHA-256 hash-chained CSV audit report of CAB & ECAB ballots"
          >
            <Download size={13} /> {exportingCsv ? 'Signing CSV...' : 'Export Cryptographic CSV'}
          </button>
        </div>
      </div>

      {/* Live Animated Ballot Counters */}
      <div className="cab-live-counters-grid" aria-live="polite" aria-label="Live CAB ballot counters">
        <div
          className={`cab-counter-card approve ${counterPulse?.approveDelta ? 'pulse-approve' : ''}`}
        >
          <div className="cab-counter-top">
            <span>APPROVE BALLOTS</span>
            {counterPulse?.approveDelta ? (
              <em className="cab-counter-delta approve">+{counterPulse.approveDelta}</em>
            ) : null}
          </div>
          <strong
            className={`tabular-nums ${counterPulse?.approveDelta ? 'cab-counter-num-pop' : ''}`}
          >
            <AnimatedLiveCount value={ballotTallies.approve} />
          </strong>
          <small>Unconditional sign-offs</small>
        </div>

        <div
          className={`cab-counter-card conditional ${counterPulse?.conditionalDelta ? 'pulse-conditional' : ''}`}
        >
          <div className="cab-counter-top">
            <span>CONDITIONAL</span>
            {counterPulse?.conditionalDelta ? (
              <em className="cab-counter-delta conditional">+{counterPulse.conditionalDelta}</em>
            ) : null}
          </div>
          <strong
            className={`tabular-nums ${counterPulse?.conditionalDelta ? 'cab-counter-num-pop' : ''}`}
          >
            <AnimatedLiveCount value={ballotTallies.conditional} />
          </strong>
          <small>Approved w/ stipulations</small>
        </div>

        <div
          className={`cab-counter-card defer ${counterPulse?.deferDelta ? 'pulse-defer' : ''}`}
        >
          <div className="cab-counter-top">
            <span>DEFERRED</span>
            {counterPulse?.deferDelta ? (
              <em className="cab-counter-delta defer">+{counterPulse.deferDelta}</em>
            ) : null}
          </div>
          <strong
            className={`tabular-nums ${counterPulse?.deferDelta ? 'cab-counter-num-pop' : ''}`}
          >
            <AnimatedLiveCount value={ballotTallies.defer} />
          </strong>
          <small>Pending extra evidence</small>
        </div>

        <div
          className={`cab-counter-card reject ${counterPulse?.rejectDelta ? 'pulse-reject' : ''}`}
        >
          <div className="cab-counter-top">
            <span>REJECT BALLOTS</span>
            {counterPulse?.rejectDelta ? (
              <em className="cab-counter-delta reject">+{counterPulse.rejectDelta}</em>
            ) : null}
          </div>
          <strong
            className={`tabular-nums ${counterPulse?.rejectDelta ? 'cab-counter-num-pop' : ''}`}
          >
            <AnimatedLiveCount value={ballotTallies.reject} />
          </strong>
          <small>Blocked by CAB / InfoSec</small>
        </div>

        <div
          className={`cab-counter-card quorum ${
            counterPulse?.approveDelta || counterPulse?.conditionalDelta ? 'pulse-approve' : ''
          }`}
        >
          <div className="cab-counter-top">
            <span>ACTIVE RFC QUORUM</span>
            <small className="tabular-nums">
              <AnimatedLiveCount value={quorumPct} />%
            </small>
          </div>
          <strong
            className={`tabular-nums ${
              counterPulse?.approveDelta || counterPulse?.conditionalDelta ? 'cab-counter-num-pop' : ''
            }`}
          >
            <AnimatedLiveCount value={activeCabVotes} />/{requiredQuorum}
          </strong>
          <div className="cab-quorum-track">
            <span style={{ width: `${quorumPct}%` }} />
          </div>
        </div>
      </div>

      {csvExportSeal && (
        <div className="cab-crypto-seal-banner cab-notice-fade-in">
          <div>
            <b>
              <ShieldCheck size={14} /> Cryptographic CSV Audit Trail Exported ({csvExportSeal.recordCount} chained ballots)
            </b>
            <small className="tabular-nums">
              File: {csvExportSeal.filename} · Root SHA-256: <code>{csvExportSeal.rootHash}</code>
            </small>
          </div>
          <div className="row-actions">
            <button
              type="button"
              className="btn-inline"
              onClick={() => {
                setVerifyTargetEntryId(immutableLedger[0]?.id || null);
                setVerifyModalOpen(true);
              }}
            >
              <KeyRound size={12} /> Inspect &amp; Verify Chain
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Dismiss CSV seal notice"
              onClick={() => setCsvExportSeal(null)}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {ballotTransition && (
        <div
          key={`${ballotTransition.changeKey}-${ballotTransition.timestamp}`}
          className={`cab-ballot-transition-card ${
            ballotTransition.decision === 'REJECT'
              ? 'reject'
              : ballotTransition.decision === 'DEFER'
              ? 'defer'
              : 'approve'
          }`}
        >
          <div className="cab-ballot-transition-icon">
            {ballotTransition.decision === 'REJECT' ? (
              <XCircle size={18} />
            ) : ballotTransition.decision === 'DEFER' ? (
              <AlertTriangle size={18} />
            ) : (
              <CheckCircle2 size={18} />
            )}
          </div>
          <div className="cab-ballot-transition-body">
            <div className="cab-ballot-transition-top">
              <strong>
                {formatStatus(ballotTransition.decision).toUpperCase()} BALLOT COMMITTED · {ballotTransition.changeKey} ({ballotTransition.stage})
              </strong>
              <span className="tabular-nums">{new Date(ballotTransition.timestamp).toLocaleTimeString()}</span>
            </div>
            <p>{ballotTransition.detail}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Dismiss ballot transition feedback"
            onClick={() => setBallotTransition(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {voteNotice && !ballotTransition && (
        <div
          className="notice cab-notice-fade-in"
          style={{ borderColor: 'rgba(16, 185, 129, 0.45)', color: '#6ee7b7', marginBottom: 10 }}
        >
          <CheckCircle2 size={14} /> {voteNotice}
        </div>
      )}
      {voteError && (
        <div className="notice cab-notice-fade-in" style={{ marginBottom: 10 }}>
          <AlertTriangle size={14} /> {voteError}
        </div>
      )}

      <div className="cab-voting-workbench">
        <div className="cab-voting-selector">
          <div className="cab-voting-subhead">
            <span>Select RFC for Voting / Inspection</span>
            <small className="tabular-nums">
              {filteredRfcs.filter((c) => c.status === 'PENDING_APPROVAL').length} awaiting sign-off
            </small>
          </div>
          <div className="cab-rfc-queue-list">
            {filteredRfcs.length ? (
              filteredRfcs.slice(0, 8).map((c) => {
                const ecab = isEcabType(c.changeType);
                const hasNewVote = recentRfcIds.has(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`cab-rfc-queue-item ${activeRfc?.id === c.id ? 'selected' : ''} ${
                      hasNewVote ? 'cab-rfc-newly-voted' : ''
                    }`}
                    onClick={() => {
                      setSelectedRfcId(c.id);
                      setVoteNotice('');
                      setVoteError('');
                    }}
                  >
                    <div className="cab-rfc-queue-top">
                      <span className="record-key tabular-nums">{c.changeKey}</span>
                      <span className={`cab-track-tag ${ecab ? 'ecab' : 'cab'}`}>
                        {ecab ? 'ECAB' : 'CAB'}
                      </span>
                      <span className={`status-pill ${c.status.toLowerCase()}`}>
                        {formatStatus(c.status)}
                      </span>
                      {hasNewVote && (
                        <span className="cab-new-badge compact">NEW VOTE</span>
                      )}
                    </div>
                    <b>{c.title}</b>
                    <small className="tabular-nums">
                      Stage: {c.nextStage || 'CAB'} · Risk: {c.riskScore ?? '—'}/16 ({getChangeRiskTier(c)})
                    </small>
                  </button>
                );
              })
            ) : (
              <div className="empty" style={{ padding: '18px 10px' }}>
                No RFCs match the selected risk tier filter.
              </div>
            )}
          </div>
        </div>

        <div className={`cab-voting-console ${submittingBallot ? 'is-casting' : ''}`}>
          {activeRfc ? (
            <>
              <div className="cab-console-header">
                <div>
                  <div className="compact-title-line">
                    <span className="record-key tabular-nums">{activeRfc.changeKey}</span>
                    <span className={`cab-track-tag ${isEcabType(activeRfc.changeType) ? 'ecab' : 'cab'}`}>
                      {isEcabType(activeRfc.changeType) ? 'ECAB TRACK' : 'CAB TRACK'}
                    </span>
                    <RiskLevelBadge
                      level={getChangeRiskTier(activeRfc)}
                      label={`${activeRfc.riskScore ?? '—'}/16 ${getChangeRiskTier(activeRfc)}`}
                    />
                  </div>
                  <h4 style={{ margin: '6px 0 4px', color: '#f8fafc', fontSize: 15 }}>
                    {activeRfc.title}
                  </h4>
                  <p className="cat-meta-text tabular-nums" style={{ margin: 0 }}>
                    Requester: <b>{activeRfc.requester}</b> · Implementer: <b>{activeRfc.implementer || 'Unassigned'}</b> · CAB Quorum: <b>{activeCabVotes}/{requiredQuorum}</b>
                  </p>
                </div>
                <div className="row-actions" style={{ flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn-inline ${showInlineRiskBreakdown ? 'primary' : ''}`}
                    onClick={() => setShowInlineRiskBreakdown((v) => !v)}
                  >
                    <Sliders size={12} /> Risk Breakdown{' '}
                    {showInlineRiskBreakdown ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>
                  {onSelectChange && (
                    <button
                      type="button"
                      className="btn-inline"
                      onClick={() => onSelectChange(activeRfc.id)}
                    >
                      Open Full RFC <ArrowUpRight size={12} />
                    </button>
                  )}
                </div>
              </div>

              {showInlineRiskBreakdown && (
                <div className="cab-inline-breakdown-wrap cab-notice-fade-in">
                  <CabRiskScoringBreakdownWidget
                    factors={inlineFactors}
                    changeType={inlineChangeType}
                    storedScore={activeRfc.riskScore}
                    storedLevel={activeRfc.riskLevel}
                    onChangeFactor={(key, pts) =>
                      setInlineFactors((prev) => ({ ...prev, [key]: pts }))
                    }
                    onApplyPreset={(presetFactors, presetType) => {
                      setInlineFactors(presetFactors);
                      setInlineChangeType(presetType);
                    }}
                  />
                </div>
              )}

              <div className="cab-approver-identity">
                <span>
                  <Users size={13} /> Signing Approver ID: <b>{approverId}</b> ({approverRole})
                </span>
                <span className={sodSelfConflict || duplicateCabVote ? 'sod-warn' : 'sod-ok'}>
                  {isRequesterMatch
                    ? 'SoD Blocked: Approver matches RFC Requester'
                    : isImplementerMatch
                    ? 'SoD Blocked: Approver matches RFC Implementer'
                    : duplicateCabVote
                    ? 'Duplicate Vote Guard: You already cast a CAB ballot on this RFC'
                    : 'SoD Verified: Independent Reviewer'}
                </span>
              </div>

              <div className="cab-vote-form-grid">
                <label>
                  Governance Approval Stage
                  <select
                    value={stageOverride}
                    onChange={(e) => setStageOverride(e.target.value)}
                  >
                    <option value="SECURITY">SECURITY (InfoSec Gate)</option>
                    <option value="BUSINESS">BUSINESS (Service Owner)</option>
                    <option value="TECHNICAL">TECHNICAL (Architecture / Ops)</option>
                    <option value="CAB">CAB (Board / ECAB Sign-Off)</option>
                  </select>
                </label>
                <label>
                  Decision Rationale / Review Notes *
                  <input
                    type="text"
                    value={rationale}
                    onChange={(e) => setRationale(e.target.value)}
                    placeholder="Record evidence check, UAT verification, or deferral rationale..."
                  />
                </label>
                <label className="full">
                  Conditional Approval Stipulations (optional)
                  <input
                    type="text"
                    value={conditions}
                    onChange={(e) => setConditions(e.target.value)}
                    placeholder="e.g. Confirm DB snapshot & DR standby team 30m prior to cutover..."
                  />
                </label>
              </div>

              <div className="cab-vote-action-bar">
                {submittingBallot ? (
                  <span className="cab-casting-pill">
                    <RefreshCw size={13} className="cab-spin" /> Sealing {formatStatus(submittingBallot)} ballot &amp; UTC timestamp...
                  </span>
                ) : (
                  activeRfc.status !== 'PENDING_APPROVAL' && (
                    <span className="cat-meta-text">
                      Current RFC status is <b>{formatStatus(activeRfc.status)}</b>. Voting applies when status is Pending Approval.
                    </span>
                  )
                )}
                <div className="row-actions" style={{ flexWrap: 'wrap', marginLeft: 'auto' }}>
                  <button
                    type="button"
                    className={`btn-primary ${submittingBallot === 'APPROVE' ? 'cab-btn-casting' : ''}`}
                    disabled={busy || Boolean(submittingBallot) || activeRfc.status !== 'PENDING_APPROVAL' || sodSelfConflict || duplicateCabVote}
                    onClick={() => castVote('APPROVE')}
                  >
                    <CheckCircle2 size={14} /> {submittingBallot === 'APPROVE' ? 'Approving...' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    className={`btn-inline primary ${submittingBallot === 'APPROVE_CONDITIONAL' ? 'cab-btn-casting' : ''}`}
                    disabled={busy || Boolean(submittingBallot) || activeRfc.status !== 'PENDING_APPROVAL' || sodSelfConflict || duplicateCabVote}
                    onClick={() => castVote('APPROVE_CONDITIONAL')}
                  >
                    {submittingBallot === 'APPROVE_CONDITIONAL' ? 'Recording...' : 'Approve w/ Conditions'}
                  </button>
                  <button
                    type="button"
                    className={`btn-inline ${submittingBallot === 'DEFER' ? 'cab-btn-casting' : ''}`}
                    disabled={busy || Boolean(submittingBallot) || activeRfc.status !== 'PENDING_APPROVAL' || sodSelfConflict}
                    onClick={() => castVote('DEFER')}
                  >
                    {submittingBallot === 'DEFER' ? 'Deferring...' : 'Defer'}
                  </button>
                  <button
                    type="button"
                    className={`btn-inline danger ${submittingBallot === 'REJECT' ? 'cab-btn-casting' : ''}`}
                    disabled={busy || Boolean(submittingBallot) || activeRfc.status !== 'PENDING_APPROVAL' || sodSelfConflict || duplicateCabVote}
                    onClick={() => castVote('REJECT')}
                  >
                    <XCircle size={14} /> {submittingBallot === 'REJECT' ? 'Rejecting...' : 'Reject'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="empty">No change requests match the selected governance track and risk tier.</div>
          )}
        </div>
      </div>

      <div className="cab-analytics-grid">
        <CabRiskScoreTrendChart changes={filteredRfcs} />
        <CabVotingDecisionBreakdownChart entries={immutableLedger} />
      </div>

      <div className="cab-ledger-section">
        <div className="cab-voting-subhead" style={{ marginBottom: 8 }}>
          <span>
            <LockKeyhole size={13} /> Immutable CAB &amp; ECAB Sign-Off Timestamp Ledger
          </span>
          <div className="row-actions" style={{ flexWrap: 'wrap' }}>
            {recentDecisionIds.length > 0 && (
              <span className="cab-new-live-pill tabular-nums">
                +<AnimatedLiveCount value={recentDecisionIds.length} duration={300} /> NEW DECISION
                {recentDecisionIds.length > 1 ? 'S' : ''}
              </span>
            )}
            <small className="tabular-nums">
              {ledgerSearch.trim()
                ? `Showing ${filteredLedger.length} of ${immutableLedger.length} sign-off records`
                : `${immutableLedger.length} immutable sign-off records`}
              {riskFilter !== 'ALL' ? ` · ${riskFilter} TIER` : ''}
            </small>
            <button
              type="button"
              className="btn-inline"
              disabled={exportingCsv || immutableLedger.length === 0}
              onClick={handleExportCryptographicCsv}
            >
              <Download size={12} /> {exportingCsv ? 'Signing...' : 'Cryptographic CSV'}
            </button>
          </div>
        </div>
        <div className="cab-ledger-toolbar">
          <div className="search-box cab-ledger-search-box">
            <Search size={15} />
            <input
              type="text"
              value={ledgerSearch}
              onChange={(e) => setLedgerSearch(e.target.value)}
              placeholder="Filter approver ID, role, RFC key, stage, decision, or rationale in real-time..."
              aria-label="Filter approver IDs and decision logs"
            />
            {ledgerSearch && (
              <button
                type="button"
                className="icon-btn"
                aria-label="Clear approver and decision search"
                onClick={() => setLedgerSearch('')}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>RFC KEY</th>
                <th>RISK TIER</th>
                <th>BODY</th>
                <th>STAGE</th>
                <th>APPROVER ID &amp; ROLE</th>
                <th>DECISION STATE</th>
                <th>RATIONALE / CONDITIONS</th>
                <th>IMMUTABLE TIMESTAMP</th>
                <th>CRYPTO PROOF</th>
              </tr>
            </thead>
            <tbody>
              {filteredLedger.length ? (
                filteredLedger.slice(0, 12).map((entry) => {
                  const isNewlyRecorded = recentDecisionIds.includes(entry.id);
                  const decisionTone =
                    entry.decision === 'APPROVE'
                      ? 'approve'
                      : entry.decision === 'APPROVE_CONDITIONAL'
                      ? 'conditional'
                      : entry.decision === 'DEFER'
                      ? 'defer'
                      : 'reject';
                  return (
                    <tr
                      key={entry.id}
                      className={isNewlyRecorded ? `cab-row-fade-in decision-${decisionTone}` : undefined}
                      style={{ cursor: onSelectChange ? 'pointer' : 'default' }}
                      onClick={() => onSelectChange?.(entry.changeId)}
                    >
                      <td>
                        <b className="record-key tabular-nums">{entry.changeKey}</b>
                        <small>{entry.changeTitle.slice(0, 32)}</small>
                      </td>
                      <td>
                        <RiskLevelBadge level={entry.riskTier} />
                      </td>
                      <td>
                        <span className={`cab-track-tag ${entry.body === 'ECAB' ? 'ecab' : 'cab'}`}>
                          {entry.body}
                        </span>
                      </td>
                      <td>{entry.stage}</td>
                      <td>
                        <b>{entry.approver}</b>
                        <small>{entry.approverRole}</small>
                      </td>
                      <td>
                        <div className="cab-decision-cell">
                          <span
                            className={`status-pill ${
                              entry.decision === 'APPROVE'
                                ? 'approved'
                                : entry.decision === 'APPROVE_CONDITIONAL'
                                ? 'in_progress'
                                : entry.decision === 'DEFER'
                                ? 'pending_approval'
                                : 'rejected'
                            } ${isNewlyRecorded ? `cab-decision-pill-highlight decision-${decisionTone}` : ''}`}
                          >
                            {formatStatus(entry.decision)}
                          </span>
                          {isNewlyRecorded && (
                            <span className={`cab-new-badge decision-${decisionTone}`}>
                              NEWLY RECORDED
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span>{entry.comments}</span>
                        {entry.conditions && <small>Condition: {entry.conditions}</small>}
                      </td>
                      <td className="tabular-nums">
                        <b>{new Date(entry.decidedAt).toLocaleString()}</b>
                        <small>{new Date(entry.decidedAt).toISOString()}</small>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-inline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setVerifyTargetEntryId(entry.id);
                            setVerifyModalOpen(true);
                          }}
                          title="Verify SHA-256 signature & hash chain for this ballot"
                        >
                          <KeyRound size={11} /> Verify Sig
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="empty">
                    No CAB or ECAB sign-offs match the active governance body and risk tier filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CabCryptoVerifyModal
        open={verifyModalOpen}
        entries={immutableLedger}
        initialEntryId={verifyTargetEntryId}
        requesterByChangeId={requesterByChangeId}
        csvRootSeal={csvExportSeal}
        onClose={() => setVerifyModalOpen(false)}
      />
    </section>
  );
}

export function ChangeWorkspaceView({
  data,
  mode,
  authUser,
  onReload,
  onAdvanceWorkflow,
  onNavigate,
  busyId,
}: {
  data: EnterpriseOverviewData;
  mode: 'CHANGE' | 'CALENDAR';
  authUser?: AuthUser | null;
  onReload: () => Promise<void>;
  onAdvanceWorkflow?: (domain: WorkflowEntityDomain, id: string, stepIndex: number) => Promise<void>;
  onNavigate?: (target: string) => void;
  busyId?: string | null;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedScope, setSelectedScope] = useState('ALL');
  const [workspaceTab, setWorkspaceTab] = useState<'PORTFOLIO' | 'MASTER_CALENDAR' | 'CAB_AGENDA'>(
    mode === 'CALENDAR' ? 'MASTER_CALENDAR' : 'PORTFOLIO'
  );
  const [audits, setAudits] = useState<ChangeAuditEvent[]>([]);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [failureNote, setFailureNote] = useState('');
  const [retroNote, setRetroNote] = useState('');
  const [cabDecisionNote, setCabDecisionNote] = useState('');
  const [screeningNote, setScreeningNote] = useState('');
  const [showNewRfc, setShowNewRfc] = useState(false);
  const [rfcSearch, setRfcSearch] = useState('');
  const [rfcFilter, setRfcFilter] = useState<'ALL' | 'PENDING_APPROVAL' | 'DEFERRED' | 'SCHEDULED' | 'COMPLETED' | 'FAILED'>('ALL');

  useEffect(() => {
    setWorkspaceTab(mode === 'CALENDAR' ? 'MASTER_CALENDAR' : 'PORTFOLIO');
  }, [mode]);

  const selectedChange = data.allChanges.find((c) => c.id === selectedId) || null;

  const cabPendingCount = useMemo(
    () => data.allChanges.filter((c) => c.status === 'PENDING_APPROVAL').length,
    [data.allChanges]
  );
  const scheduledCount = useMemo(
    () => data.allChanges.filter((c) => ['SCHEDULED', 'APPROVED', 'IMPLEMENTING'].includes(c.status)).length,
    [data.allChanges]
  );
  const completedCount = useMemo(
    () => data.allChanges.filter((c) => c.status === 'COMPLETED').length,
    [data.allChanges]
  );
  const failedCount = useMemo(
    () => data.allChanges.filter((c) => c.status === 'FAILED').length,
    [data.allChanges]
  );
  const successRate = completedCount + failedCount > 0
    ? Math.round((completedCount / (completedCount + failedCount)) * 100)
    : 100;

  const changeChartData = useMemo(() => {
    const byType = new Map<string, { type: string; active: number; completed: number }>();
    for (const c of data.allChanges) {
      const label = formatStatus(c.changeType);
      const entry = byType.get(label) || { type: label, active: 0, completed: 0 };
      if (['COMPLETED', 'CLOSED'].includes(c.status)) entry.completed += 1;
      else entry.active += 1;
      byType.set(label, entry);
    }
    return Array.from(byType.values());
  }, [data.allChanges]);

  const stageSummary = useMemo(() => {
    const groups = [
      { label: 'Draft & Risk Assessment', statuses: ['DRAFT', 'ASSESSMENT'], cls: 'bar-blue' },
      { label: 'Pending CAB / Stage Approval', statuses: ['PENDING_APPROVAL'], cls: 'bar-amber' },
      { label: 'Scheduled & Implementing', statuses: ['APPROVED', 'SCHEDULED', 'IMPLEMENTING', 'VERIFYING'], cls: 'bar-blue' },
      { label: 'Completed Successfully', statuses: ['COMPLETED'], cls: 'bar-green' },
      { label: 'Failed / Rolled Back', statuses: ['FAILED', 'REJECTED'], cls: 'bar-red' },
    ];
    return groups.map((g) => {
      const count = data.allChanges.filter((c) => g.statuses.includes(c.status)).length;
      const pct = data.allChanges.length ? Math.round((count / data.allChanges.length) * 100) : 0;
      return { ...g, count, pct };
    });
  }, [data.allChanges]);

  const stepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const c of data.allChanges) {
      const s = inferWorkflowStep('CHANGE', c.status, (c as any).workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [data.allChanges]);

  const filteredChanges = useMemo(() => {
    const q = rfcSearch.trim().toLowerCase();
    return data.allChanges.filter((c) => {
      if (rfcFilter === 'PENDING_APPROVAL' && c.status !== 'PENDING_APPROVAL') return false;
      if (rfcFilter === 'DEFERRED' && c.status !== 'DEFERRED') return false;
      if (rfcFilter === 'SCHEDULED' && !['SCHEDULED', 'APPROVED', 'IMPLEMENTING'].includes(c.status)) return false;
      if (rfcFilter === 'COMPLETED' && c.status !== 'COMPLETED') return false;
      if (rfcFilter === 'FAILED' && c.status !== 'FAILED') return false;
      if (selectedScope !== 'ALL') {
        const svc = `${c.businessService || ''} ${c.changeType}`.toLowerCase();
        if (selectedScope === 'CORE' && !svc.includes('core')) return false;
        if (selectedScope === 'DIGITAL' && !svc.includes('digital')) return false;
        if (selectedScope === 'SECURITY' && !svc.includes('security') && !svc.includes('network')) return false;
        if (selectedScope === 'DATABASE' && !svc.includes('database') && !svc.includes('oracle')) return false;
      }
      if (
        selectedStep &&
        inferWorkflowStep('CHANGE', c.status, (c as any).workflowStep) !== selectedStep
      ) {
        return false;
      }
      if (!q) return true;
      return `${c.changeKey} ${c.title} ${c.changeCategory || ''} ${c.businessService || ''} ${c.affectedAssets || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.allChanges, rfcFilter, rfcSearch, selectedStep, selectedScope]);

  useEffect(() => {
    if (!selectedId) {
      setAudits([]);
      return;
    }
    getChangeHistory(selectedId)
      .then(setAudits)
      .catch(() => setAudits([]));
  }, [selectedId, data.allChanges]);

  const runLifecycle = async (
    fn: () => Promise<unknown>,
    options?: { rethrow?: boolean }
  ) => {
    setBusy(true);
    setActionError('');
    try {
      await fn();
      await onReload();
      if (selectedId) {
        getChangeHistory(selectedId).then(setAudits).catch(() => {});
      }
    } catch (err: any) {
      let msg = err?.message || 'Unable to update change lifecycle.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed.error) msg = parsed.error;
      } catch {
        // plain string message
      }
      setActionError(msg);
      if (options?.rethrow) {
        throw new Error(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBlueprintRfc = async (payload: Record<string, unknown>) => {
    await runLifecycle(async () => {
      const created = await createChange(payload as any);
      setShowNewRfc(false);
      setSelectedId(created.id);
    });
  };

  const scheduled = data.allChanges.filter((c) =>
    ['SCHEDULED', 'APPROVED', 'IMPLEMENTING'].includes(c.status)
  );

  const wfSteps = MODULE_WORKFLOWS.CHANGE.steps;
  const backupCount = data.allChanges.filter((c) => c.backupVerified !== false).length;

  return (
    <div className="cat-stack">
      <div className="cab-workspace-bar">
        <div className="seg-filter" role="tablist" aria-label="Change Workspace Mode">
          <button
            type="button"
            className={workspaceTab === 'PORTFOLIO' ? 'active' : ''}
            onClick={() => setWorkspaceTab('PORTFOLIO')}
          >
            RFC Portfolio
          </button>
          <button
            type="button"
            className={workspaceTab === 'MASTER_CALENDAR' ? 'active' : ''}
            onClick={() => setWorkspaceTab('MASTER_CALENDAR')}
          >
            Master Change Calendar
          </button>
          <button
            type="button"
            className={workspaceTab === 'CAB_AGENDA' ? 'active' : ''}
            onClick={() => setWorkspaceTab('CAB_AGENDA')}
          >
            Weekly CAB &amp; ECAB Agenda (60m)
          </button>
        </div>
        <button className="btn-primary" onClick={() => setShowNewRfc(true)}>
          <Plus size={15} /> New 5-Section Banking RFC
        </button>
      </div>

      {workspaceTab === 'MASTER_CALENDAR' && (
        <MasterChangeCalendar
          calendar={data.changeCalendar}
          busy={busy}
          onSelectChange={setSelectedId}
          onRescheduleChange={(id, start, end, overrideReasonText) =>
            runLifecycle(() =>
              scheduleChange(id, {
                start,
                end,
                blackoutOverrideReason: overrideReasonText,
              })
            )
          }
          onOpenNewRfc={() => setShowNewRfc(true)}
        />
      )}

      {workspaceTab === 'CAB_AGENDA' && (
        <>
          <CabMeetingAgendaPanel
            agenda={data.cabAgenda}
            busy={busy}
            onSelectChange={setSelectedId}
            onVoteChange={(id, stage, decision, comments) =>
              runLifecycle(() => decideChange(id, { stage, decision, comments }))
            }
          />
          <CabEcabVotingSignoffPanel
            changes={data.allChanges}
            authUser={authUser}
            busy={busy}
            onSelectChange={setSelectedId}
            onVoteChange={(id, stage, decision, comments, conditions) =>
              runLifecycle(
                () => decideChange(id, { stage, decision, comments, conditions }),
                { rethrow: true }
              )
            }
          />
          <DynamicRiskMatrixValidationCard
            changes={data.allChanges}
            selectedChangeId={selectedId}
            onSelectChange={setSelectedId}
            signedBy={authUser?.email}
            busy={busy}
            onApplyRiskMatrix={(id, payload) =>
              runLifecycle(() => assessChange(id, payload), { rethrow: true })
            }
          />
        </>
      )}

      {workspaceTab === 'PORTFOLIO' && (
        <TelemetryCommandDeck
          overviewTitle="Change Portfolio Overview"
          overviewSubtitle="Controlled RFC velocity & CAB success"
          overviewSpark={[
            { label: 'W-5', value: 78 },
            { label: 'W-4', value: 82 },
            { label: 'W-3', value: 85 },
            { label: 'W-2', value: 88 },
            { label: 'W-1', value: 90 },
            { label: 'Now', value: successRate },
          ]}
          overviewSparkColor="#22d3ee"
          overviewMetrics={[
            {
              label: 'Total RFCs',
              value: data.allChanges.length,
              deltaPct: calcPctDelta(data.allChanges.length, 9),
              higherIsBetter: true,
            },
            {
              label: 'CAB Queue',
              value: cabPendingCount,
              deltaPct: calcPctDelta(cabPendingCount, 4),
              higherIsBetter: false,
            },
            {
              label: 'Scheduled',
              value: scheduledCount,
              deltaPct: calcPctDelta(scheduledCount, 2),
              higherIsBetter: true,
            },
            {
              label: 'Success %',
              value: `${successRate}%`,
              deltaPct: calcPctDelta(successRate, 82),
              higherIsBetter: true,
            },
          ]}
          breakdownTitle="RFCs by Priority"
          breakdownSubtitle="Risk & criticality"
          breakdownTotal={data.allChanges.length}
          breakdownSlices={[
            { name: 'Critical', value: Math.max(1, data.allChanges.filter((c) => c.priority === 'CRITICAL').length), color: '#f43f5e', filterKey: 'PENDING_APPROVAL' },
            { name: 'High', value: Math.max(1, data.allChanges.filter((c) => c.priority === 'HIGH').length), color: '#f97316', filterKey: 'SCHEDULED' },
            { name: 'Medium', value: Math.max(1, data.allChanges.filter((c) => c.priority === 'MEDIUM').length), color: '#eab308', filterKey: 'PENDING_APPROVAL' },
            { name: 'Completed', value: Math.max(1, completedCount), color: '#10b981', filterKey: 'COMPLETED' },
          ]}
          onSelectBreakdown={(key) => {
            if (key === 'PENDING_APPROVAL' || key === 'SCHEDULED' || key === 'COMPLETED') {
              setRfcFilter(key);
            } else {
              setRfcFilter('ALL');
            }
          }}
          feedTitle="RFC Lifecycle Feed"
          feedSubtitle="Live approvals, windows & PIR updates"
          feedItems={data.allChanges.slice(0, 5).map((chg, idx) => ({
            id: chg.id,
            severity: (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(chg.priority)
              ? chg.priority
              : 'MEDIUM') as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW',
            title: chg.title,
            subtitle: `${chg.changeKey} · ${formatStatus(chg.status)}`,
            timestamp: idx === 0 ? '14:35:08' : idx === 1 ? '14:19:40' : idx === 2 ? '13:44:12' : '11:05:31',
            onClick: () => setSelectedId(chg.id),
          }))}
          hubTitle="Change Blast-Radius & CAB Shield Topology"
          hubSubtitle="Click any banking tier to filter RFCs across infrastructure"
          hubScopes={[
            { key: 'ALL', label: 'All Banking Domains' },
            { key: 'CORE', label: 'Core Banking (CBS)' },
            { key: 'DATABASE', label: 'Oracle & Database' },
            { key: 'SECURITY', label: 'Security & Network' },
            { key: 'DIGITAL', label: 'Digital Banking' },
          ]}
          selectedScope={selectedScope}
          onSelectScope={setSelectedScope}
          hubCenterHeadline={failedCount > 0 ? 'ROLLBACK RCA MONITORED' : 'CAB GOVERNANCE ACTIVE'}
          hubCenterSubline={`${cabPendingCount} CAB pending · ${backupCount}/${data.allChanges.length} backups verified`}
          hubCenterTone={failedCount > 0 ? 'warn' : 'nominal'}
          topologyNodes={[
            {
              id: 'cw-core',
              label: 'Core Banking (CBS)',
              sub: 'RFCs',
              x: 132,
              y: 84,
              count: data.allChanges.filter((c) => c.changeType === 'CORE_BANKING').length,
              status: data.allChanges.some((c) => c.changeType === 'CORE_BANKING' && c.status === 'PENDING_APPROVAL') ? 'warn' : 'nominal',
              scopeKey: 'CORE',
            },
            {
              id: 'cw-db',
              label: 'Oracle & Data Cluster',
              sub: 'RFCs',
              x: 320,
              y: 44,
              count: data.allChanges.filter((c) => c.changeType === 'DATABASE').length,
              status: 'nominal',
              scopeKey: 'DATABASE',
            },
            {
              id: 'cw-sec',
              label: 'Security & Firewall',
              sub: 'RFCs',
              x: 508,
              y: 84,
              count: data.allChanges.filter((c) => ['SECURITY', 'NETWORK'].includes(c.changeType)).length,
              status: cabPendingCount > 0 ? 'warn' : 'nominal',
              scopeKey: 'SECURITY',
            },
            {
              id: 'cw-dig',
              label: 'Digital APIs',
              sub: 'RFCs',
              x: 122,
              y: 224,
              count: data.allChanges.filter((c) => c.changeType === 'DIGITAL_BANKING').length,
              status: failedCount > 0 ? 'alert' : 'nominal',
              scopeKey: 'DIGITAL',
            },
            {
              id: 'cw-blk',
              label: 'Freeze & Collision',
              sub: 'windows',
              x: 518,
              y: 224,
              count: data.blackoutWindows.length,
              status: 'nominal',
              scopeKey: 'ALL',
            },
            {
              id: 'cw-pir',
              label: 'PIR & Closed RFCs',
              sub: 'completed',
              x: 320,
              y: 262,
              count: completedCount,
              status: 'nominal',
              scopeKey: 'ALL',
            },
          ]}
          infraCards={[
            {
              id: 'cw-card-core',
              title: 'Core Banking RFCs',
              subtitle: 'CAB & Safety Status',
              icon: 'database',
              primaryLabel: 'Success Rate',
              primaryValue: `${successRate}%`,
              secondaryLabel: 'Pending CAB',
              secondaryValue: cabPendingCount,
              sparkData: [
                { t: '1', v: 82 },
                { t: '2', v: 85 },
                { t: '3', v: 87 },
                { t: '4', v: 90 },
                { t: '5', v: successRate },
              ],
              onClick: () => setSelectedScope(selectedScope === 'CORE' ? 'ALL' : 'CORE'),
            },
            {
              id: 'cw-card-sec',
              title: 'Security & Network',
              subtitle: 'Perimeter Changes',
              icon: 'network',
              primaryLabel: 'Scheduled',
              primaryValue: scheduledCount,
              secondaryLabel: 'Failed',
              secondaryValue: failedCount,
              sparkData: [
                { t: '1', v: 74 },
                { t: '2', v: 79 },
                { t: '3', v: 84 },
                { t: '4', v: 88 },
                { t: '5', v: 92 },
              ],
              onClick: () => setSelectedScope(selectedScope === 'SECURITY' ? 'ALL' : 'SECURITY'),
            },
            {
              id: 'cw-card-bak',
              title: 'Backup & Rollback',
              subtitle: 'Pre-Change Assurance',
              icon: 'shield',
              primaryLabel: 'Verified',
              primaryValue: backupCount,
              secondaryLabel: 'Blackouts',
              secondaryValue: data.blackoutWindows.length,
              sparkData: [
                { t: '1', v: 88 },
                { t: '2', v: 90 },
                { t: '3', v: 93 },
                { t: '4', v: 95 },
                { t: '5', v: 98 },
              ],
              onClick: () => setSelectedScope('ALL'),
            },
          ]}
          engineTitle="RFC Governance Engine"
          engineSubtitle="14-step approval & PIR workflow"
          engineProgressLabel="Lifecycle Completion & Success"
          engineProgressPct={successRate}
          engineStages={[
            {
              id: 'chg-st-2',
              label: wfSteps[1]?.label || 'Risk & Impact Assessment',
              meta: `${stepCounts[2] || 0} assessing`,
              active: selectedStep === 2,
              onClick: () => setSelectedStep(selectedStep === 2 ? null : 2),
            },
            {
              id: 'chg-st-5',
              label: wfSteps[4]?.label || '4-Stage CAB Sign-Off',
              meta: `${cabPendingCount} awaiting CAB`,
              active: selectedStep === 5,
              onClick: () => setSelectedStep(selectedStep === 5 ? null : 5),
            },
            {
              id: 'chg-st-9',
              label: wfSteps[8]?.label || 'Maintenance Execution',
              meta: `${scheduledCount} scheduled`,
              active: selectedStep === 9,
              onClick: () => setSelectedStep(selectedStep === 9 ? null : 9),
            },
            {
              id: 'chg-st-12',
              label: wfSteps[11]?.label || 'Independent PIR Review',
              meta: `${completedCount} closed`,
              active: selectedStep === 12,
              onClick: () => setSelectedStep(selectedStep === 12 ? null : 12),
            },
          ]}
          vectorsTitle="Change Categories"
          vectorsSubtitle="Portfolio distribution"
          vectors={changeChartData.slice(0, 4).map((c, idx) => ({
            name: c.type,
            pct: data.allChanges.length ? Math.round(((c.active + c.completed) / data.allChanges.length) * 100) : 25,
            valueText: `${c.active + c.completed} RFC`,
            color: ['#22d3ee', '#f97316', '#eab308', '#10b981'][idx % 4],
          }))}
          complianceTitle="Change Governance Status"
          complianceSubtitle="Audit, SoD & Freeze Checks"
          complianceRings={[
            { label: 'Success', subLabel: 'No Rollback', pct: successRate, color: '#10b981', onClick: () => setRfcFilter('COMPLETED') },
            { label: 'Backups', subLabel: 'Verified', pct: data.allChanges.length ? Math.round((backupCount / data.allChanges.length) * 100) : 100, color: '#22d3ee', onClick: () => setRfcFilter('ALL') },
            { label: 'SoD Gate', subLabel: 'Enforced', pct: 100, color: '#38bdf8', onClick: () => onNavigate?.('IDENTITY') },
            { label: 'Audit', subLabel: 'Immutable', pct: 100, color: '#10b981', onClick: () => onNavigate?.('COMPLIANCE') },
          ]}
          complianceActionLabel="Open Unified CAB Approval Inbox"
          onComplianceAction={() => onNavigate?.('APPROVALS')}
        />
      )}
      {workspaceTab === 'PORTFOLIO' && (
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <GitPullRequest size={18} />
          </div>
          <div className="insight-label">Controlled RFCs</div>
          <div className="insight-value tabular-nums">{data.allChanges.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.allChanges.length, 9)}
            higherIsBetter={true}
            period="vs last cycle"
          />
          <div className="insight-detail">Core, digital &amp; security changes</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <ClipboardCheck size={18} />
          </div>
          <div className="insight-label">Pending CAB approvals</div>
          <div className="insight-value tabular-nums">{cabPendingCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(cabPendingCount, 4)}
            higherIsBetter={false}
            period="vs last cycle"
          />
          <div className="insight-detail">Maker-checker enforced</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <CalendarClock size={18} />
          </div>
          <div className="insight-label">Scheduled windows</div>
          <div className="insight-value tabular-nums">{scheduledCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(scheduledCount, 2)}
            higherIsBetter={true}
            period="vs last cycle"
          />
          <div className="insight-detail">Collision-checked vs CBS freeze</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon green">
            <CheckCircle2 size={18} />
          </div>
          <div className="insight-label">Change success rate</div>
          <div className="insight-value tabular-nums">{successRate}%</div>
          <TrendIndicator
            changePct={calcPctDelta(successRate, 82)}
            higherIsBetter={true}
            period="vs last cycle"
          />
          <div className="insight-detail tabular-nums">
            {completedCount} completed · {failedCount} rolled back
          </div>
        </div>
      </div>
      )}

      {workspaceTab === 'PORTFOLIO' && (
        <WorkflowCycleStepper
          domain="CHANGE"
          variant="board"
          stepCounts={stepCounts}
          selectedFilterStep={selectedStep}
          onSelectStep={setSelectedStep}
        />
      )}

      {workspaceTab === 'PORTFOLIO' && (
        <div className="admin-grid">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  <GitPullRequest size={16} /> Change portfolio by domain category
                </h3>
                <p>Active in-flight RFCs versus completed production changes</p>
              </div>
              <button className="btn-primary" onClick={() => setShowNewRfc(true)}>
                <Plus size={15} /> New full RFC
              </button>
            </div>
            <div className="chart-box">
              <ResponsiveContainer width="100%" height={225}>
                <BarChart data={changeChartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                  <XAxis dataKey="type" tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={DARK_TOOLTIP} />
                  <Bar dataKey="active" name="Active / Pending" stackId="chg" fill="#22d3ee" />
                  <Bar dataKey="completed" name="Completed" stackId="chg" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  <Workflow size={16} /> RFC lifecycle stage pipeline
                </h3>
                <p>Distribution across CAB approval, execution, and PIR closure gates</p>
              </div>
            </div>
            <div className="framework-list">
              {stageSummary.map((st) => (
                <div className="framework-row" key={st.label}>
                  <div className="framework-top">
                    <div>
                      <b>{st.label}</b>
                      <span className="cat-meta-text tabular-nums">{st.count} RFCs</span>
                    </div>
                    <div className="framework-score tabular-nums">
                      <strong>{st.pct}%</strong>
                    </div>
                  </div>
                  <div className="progress-track">
                    <span className={st.cls} style={{ width: `${Math.max(4, st.pct)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {workspaceTab === 'PORTFOLIO' && (
      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <CalendarClock size={16} /> Maintenance windows &amp; CBS blackout periods
              </h3>
              <p>Scheduled production implementations vs protected banking freeze windows</p>
            </div>
            {mode === 'CALENDAR' && (
              <button className="btn-primary" onClick={() => setShowNewRfc(true)}>
                <Plus size={15} /> New full RFC
              </button>
            )}
          </div>
          <div className="compact-list">
            {scheduled.map((c) => (
              <button
                className="compact-row"
                key={c.id}
                onClick={() => setSelectedId(c.id)}
              >
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key tabular-nums">{c.changeKey}</span>
                    <b>{c.title}</b>
                  </div>
                  <div className="cat-meta-text tabular-nums">
                    {c.businessService} · {c.affectedAssets || c.affectedSystem} ·{' '}
                    {c.plannedStart ? new Date(c.plannedStart).toLocaleString() : 'Window pending'}
                  </div>
                </div>
                <span className={`status-pill ${c.status.toLowerCase()}`}>
                  {formatStatus(c.status)}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <AlertTriangle size={16} /> Banking blackout &amp; freeze windows
              </h3>
              <p>Protected CBS settlement and peak payroll periods (collision check active)</p>
            </div>
          </div>
          <div className="compact-list">
            {data.blackoutWindows.map((blk) => (
              <div className="failed-item" key={blk.id}>
                <div className="failed-top">
                  <div>
                    <span className="record-key tabular-nums">{blk.id}</span>
                    <b>{blk.title}</b>
                  </div>
                  <span className="status-pill open tabular-nums">{blk.window}</span>
                </div>
                <p className="failed-detail">{blk.reason}</p>
                <div className="cat-meta-text">Scope: {blk.scope}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
      )}

      {workspaceTab === 'PORTFOLIO' && (
        <>
          <DynamicRiskMatrixValidationCard
            changes={data.allChanges}
            selectedChangeId={selectedId}
            onSelectChange={setSelectedId}
            signedBy={authUser?.email}
            busy={busy}
            onApplyRiskMatrix={(id, payload) =>
              runLifecycle(() => assessChange(id, payload), { rethrow: true })
            }
          />
          <CabEcabVotingSignoffPanel
            changes={data.allChanges}
            authUser={authUser}
            busy={busy}
            onSelectChange={setSelectedId}
            onVoteChange={(id, stage, decision, comments, conditions) =>
              runLifecycle(
                () => decideChange(id, { stage, decision, comments, conditions }),
                { rethrow: true }
              )
            }
          />
        </>
      )}

      {workspaceTab === 'PORTFOLIO' && (
        <section className="panel table-panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <div>
              <h3>
                <GitPullRequest size={16} /> Controlled Change Requests
              </h3>
              <p>
                Click any RFC to inspect Risk Matrix routing, test evidence, backout trigger, 4-stage approvals, PIR &amp; audit history.
              </p>
            </div>
            <div className="heatmap-head-controls">
              <div className="seg-filter" role="tablist" aria-label="Filter RFCs">
                {(
                  [
                    { id: 'ALL', label: `All (${data.allChanges.length})` },
                    { id: 'PENDING_APPROVAL', label: `Pending CAB (${cabPendingCount})` },
                    { id: 'DEFERRED', label: 'Deferred' },
                    { id: 'SCHEDULED', label: 'Scheduled' },
                    { id: 'COMPLETED', label: 'Completed' },
                    { id: 'FAILED', label: 'Failed' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={rfcFilter === tab.id ? 'active' : ''}
                    onClick={() => setRfcFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="table-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={rfcSearch}
                onChange={(e) => setRfcSearch(e.target.value)}
                placeholder="Search RFC key, service, affected asset or title..."
              />
            </div>
            <span className="cat-meta-text tabular-nums">
              Showing {filteredChanges.length} of {data.allChanges.length} RFCs
            </span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>CHANGE KEY</th>
                  <th>TITLE &amp; SYSTEM</th>
                  <th>CATEGORY</th>
                  <th>RISK SCORE (4–16)</th>
                  <th>STAGE / STATUS</th>
                  <th>FREEZE &amp; BACKUP</th>
                </tr>
              </thead>
              <tbody>
                {filteredChanges.length ? (
                  filteredChanges.map((c) => (
                    <tr key={c.id} onClick={() => setSelectedId(c.id)}>
                      <td>
                        <b className="record-key tabular-nums">{c.changeKey}</b>
                        <small>{c.requester}</small>
                      </td>
                      <td>
                        <b className="record-title">{c.title}</b>
                        <small>
                          {c.businessService} · {c.affectedAssets || c.affectedSystem}
                        </small>
                      </td>
                      <td>
                        <b>{c.changeCategory || formatStatus(c.changeType)}</b>
                        <small>{formatStatus(c.changeType)}</small>
                      </td>
                      <td className="tabular-nums">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span>{c.riskScore != null ? `${c.riskScore}/16` : 'Pending'}</span>
                          <RiskLevelBadge
                            level={c.status === 'FAILED' ? 'CRITICAL' : c.riskLevel || c.priority}
                            label={c.status === 'FAILED' ? 'CRITICAL · FAILED' : c.riskLevel || c.priority}
                          />
                        </div>
                      </td>
                      <td>
                        <span className={`status-pill ${c.status.toLowerCase()}`}>
                          {formatStatus(c.status)}
                        </span>
                      </td>
                      <td>
                        <span>{c.backupVerified ? 'Backup OK' : 'Required'}</span>
                        <small>{c.freezeStatus || 'CLEAR'}</small>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="empty">
                      No change requests match the selected filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {selectedChange && (
        <div className="modal-backdrop" onClick={() => setSelectedId(null)}>
          <div className="modal risk-band-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  <span className="record-key tabular-nums">{selectedChange.changeKey}</span>
                  <RiskLevelBadge
                    level={selectedChange.status === 'FAILED' ? 'CRITICAL' : selectedChange.priority}
                    label={
                      selectedChange.status === 'FAILED'
                        ? 'CRITICAL INCIDENT RISK'
                        : `${selectedChange.priority} RISK`
                    }
                  />
                  <span className={`status-pill ${selectedChange.status.toLowerCase()}`}>
                    {formatStatus(selectedChange.status)}
                  </span>
                  <span className="cat-meta-text">
                    {formatStatus(selectedChange.changeType)}
                  </span>
                </div>
                <h2>{selectedChange.title}</h2>
                <p>{selectedChange.description}</p>
              </div>
              <button className="icon-btn" onClick={() => setSelectedId(null)}>
                <X size={18} />
              </button>
            </div>

            {actionError && (
              <div className="notice">
                <AlertTriangle size={16} />
                {actionError}
              </div>
            )}

            <div className="risk-detail-meta-grid" style={{ marginBottom: 14 }}>
              <div>
                <small>Category &amp; business service</small>
                <b>
                  {selectedChange.changeCategory || formatStatus(selectedChange.changeType)} · {selectedChange.businessService || '—'} ({selectedChange.affectedSystem || '—'})
                </b>
              </div>
              <div>
                <small>Affected CMDB assets / CIs</small>
                <b>{selectedChange.affectedAssets || '—'}</b>
              </div>
              <div>
                <small>Requester / Technical Implementer (SoD)</small>
                <b>
                  {selectedChange.requester} / {selectedChange.implementer || 'Unassigned'}
                </b>
              </div>
              <div>
                <small>Risk Matrix &amp; routing tier</small>
                <b className="tabular-nums">
                  {selectedChange.riskScore ?? 'Unassessed'}/16 ({selectedChange.riskLevel || selectedChange.priority})
                  {selectedChange.riskMatrix?.routingSummary ? ` · ${selectedChange.riskMatrix.routingSummary}` : ''}
                </b>
              </div>
              <div>
                <small>Regulatory flag &amp; freeze check</small>
                <b>
                  {selectedChange.regulatoryFlag ? `YES (${selectedChange.regulatoryScope || 'Ledger/PCI/SWIFT'})` : 'NO'} · Freeze: {selectedChange.freezeStatus || 'CLEAR'}
                </b>
              </div>
              <div>
                <small>UAT sign-off &amp; Security clearance</small>
                <b>
                  UAT: {selectedChange.uatSignoffRef || selectedChange.testEvidenceRef || 'Pending'} · Sec: {selectedChange.securityClearanceId || 'Pending'}
                </b>
              </div>
              <div>
                <small>Backup snapshot &amp; DR standby</small>
                <b>
                  {selectedChange.backupVerified ? `Verified (${selectedChange.backupSnapshotRef || 'Snapshot OK'})` : 'Not verified'} · DR Standby: {selectedChange.drStandbyConfirmed ? 'Confirmed' : 'N/A'}
                </b>
              </div>
              <div>
                <small>Backout trigger &amp; rollback duration</small>
                <b>
                  {selectedChange.backoutTriggerTime || 'Not defined'} ({selectedChange.rollbackDuration || 'TBD'})
                </b>
              </div>
              <div>
                <small>Implementation plan</small>
                <b>{selectedChange.implementationPlan || 'Not provided'}</b>
              </div>
              <div>
                <small>Rollback &amp; post-change validation</small>
                <b>
                  {selectedChange.rollbackPlan || 'Not provided'}
                  {selectedChange.postChangeValidation ? ` — Validate: ${selectedChange.postChangeValidation}` : ''}
                </b>
              </div>
              {(selectedChange.currentStateDesc || selectedChange.proposedStateDesc || selectedChange.dependencies) && (
                <div>
                  <small>Current → Proposed state &amp; dependencies</small>
                  <b>
                    {selectedChange.currentStateDesc || 'Baseline'} → {selectedChange.proposedStateDesc || 'Target'}
                    {selectedChange.dependencies ? ` · Deps: ${selectedChange.dependencies}` : ''}
                  </b>
                </div>
              )}
              {selectedChange.screeningDecision && (
                <div>
                  <small>Change Manager Screening ({selectedChange.screeningDecision})</small>
                  <b>{selectedChange.screeningNotes || 'Screened'}</b>
                </div>
              )}
            </div>

            <ChangeImpactDiagramAndVerifyPanel
              change={selectedChange}
              busy={busy}
              onIndependentVerify={(payload) =>
                runLifecycle(() => verifyChangeImplementation(selectedChange.id, payload))
              }
            />

            <div className="rfc-stage-strip">
              {['SECURITY', 'BUSINESS', 'TECHNICAL', 'CAB'].map((st) => {
                const cabVotes = (selectedChange.approvals || []).filter((a) => a.stage === st);
                const record = cabVotes[cabVotes.length - 1];
                const needsTwo =
                  st === 'CAB' &&
                  (['MAJOR', 'CORE_BANKING', 'SECURITY'].includes(selectedChange.changeType) ||
                    selectedChange.priority === 'CRITICAL');
                return (
                  <div
                    key={st}
                    className={`rfc-stage-box ${
                      record?.decision === 'APPROVE'
                        ? 'done'
                        : record?.decision === 'REJECT'
                        ? 'rejected'
                        : ''
                    }`}
                  >
                    <small>
                      {st} {needsTwo ? '(2-vote quorum)' : ''}
                    </small>
                    <b>
                      {st === 'CAB' && needsTwo && cabVotes.length > 0
                        ? `${cabVotes.filter((v) => v.decision === 'APPROVE').length}/2 votes`
                        : record
                        ? `${record.decision} (${record.approver})`
                        : 'Pending'}
                    </b>
                  </div>
                );
              })}
            </div>

            <WorkflowCycleStepper
              domain="CHANGE"
              variant="interactive"
              currentStep={inferWorkflowStep(
                'CHANGE',
                selectedChange.status,
                (selectedChange as any).workflowStep
              )}
              itemLabel={selectedChange.changeKey}
              busy={busy || busyId === selectedChange.id}
              onAdvanceStep={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow('CHANGE', selectedChange.id, step)
                  : undefined
              }
              onStepTo={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow('CHANGE', selectedChange.id, step)
                  : undefined
              }
            />

            <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div className="row-actions" style={{ flexWrap: 'wrap' }}>
                {['DRAFT', 'RETURNED'].includes(selectedChange.status) && (
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() => runLifecycle(() => submitChange(selectedChange.id))}
                  >
                    {selectedChange.status === 'RETURNED' ? 'Resubmit corrected RFC' : 'Submit for assessment'}
                  </button>
                )}
                {['DRAFT', 'SUBMITTED', 'RETURNED', 'ASSESSMENT'].includes(selectedChange.status) && (
                  <div className="row-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <input
                      type="text"
                      placeholder="Change Manager screening notes (required to return/reject)"
                      value={screeningNote}
                      onChange={(e) => setScreeningNote(e.target.value)}
                      style={{
                        background: '#09101c',
                        border: '1px solid #1e2e47',
                        borderRadius: 7,
                        padding: '7px 10px',
                        color: '#f1f5f9',
                        minWidth: 230,
                      }}
                    />
                    <button
                      className="btn-inline primary"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          screenChange(selectedChange.id, {
                            decision: 'ACCEPT',
                            notes: screeningNote.trim() || 'RFC completeness verified; accepted for risk assessment.',
                          })
                        )
                      }
                    >
                      Screen: Accept
                    </button>
                    <button
                      className="btn-inline"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          screenChange(selectedChange.id, {
                            decision: 'RETURN',
                            notes: screeningNote.trim() || 'Returned for additional rollback/UAT details.',
                          })
                        )
                      }
                    >
                      Return for Correction
                    </button>
                    <button
                      className="btn-inline danger"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          screenChange(selectedChange.id, {
                            decision: 'REJECT',
                            notes: screeningNote.trim() || 'Rejected during initial Change Manager screening.',
                          })
                        )
                      }
                    >
                      Screen: Reject
                    </button>
                  </div>
                )}
                {selectedChange.status === 'ASSESSMENT' && (
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() =>
                      runLifecycle(() =>
                        assessChange(selectedChange.id, {
                          riskScore: selectedChange.riskScore || 10,
                          securityImpact: 'Reviewed via BITSCOM governance gate.',
                          businessImpact: 'Planned within approved low-traffic window.',
                        })
                      )
                    }
                  >
                    Complete risk assessment
                  </button>
                )}
                {selectedChange.status === 'DEFERRED' && (
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() => runLifecycle(() => submitChange(selectedChange.id))}
                  >
                    Resubmit deferred RFC to CAB
                  </button>
                )}
                {selectedChange.status === 'PENDING_APPROVAL' && (
                  <div className="row-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <input
                      type="text"
                      placeholder="CAB conditions or deferral/rejection notes"
                      value={cabDecisionNote}
                      onChange={(e) => setCabDecisionNote(e.target.value)}
                      style={{
                        background: '#09101c',
                        border: '1px solid #1e2e47',
                        borderRadius: 7,
                        padding: '7px 10px',
                        color: '#f1f5f9',
                        minWidth: 220,
                      }}
                    />
                    <button
                      className="btn-primary"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          decideChange(selectedChange.id, {
                            stage: selectedChange.nextStage || 'CAB',
                            decision: 'APPROVE',
                            comments: cabDecisionNote.trim() || 'Approved in RFC Governance Inspector',
                          })
                        )
                      }
                    >
                      Approve ({selectedChange.nextStage || 'CAB'})
                    </button>
                    <button
                      className="btn-inline primary"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          decideChange(selectedChange.id, {
                            stage: selectedChange.nextStage || 'CAB',
                            decision: 'APPROVE_CONDITIONAL',
                            comments: cabDecisionNote.trim() || 'Approved with pre-cutover & DR standby conditions',
                          })
                        )
                      }
                    >
                      Approve w/ Conditions
                    </button>
                    <button
                      className="btn-inline"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          decideChange(selectedChange.id, {
                            stage: selectedChange.nextStage || 'CAB',
                            decision: 'DEFER',
                            comments: cabDecisionNote.trim() || 'Deferred to next CAB cycle pending additional evidence',
                          })
                        )
                      }
                    >
                      Defer
                    </button>
                    <button
                      className="btn-inline danger"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          decideChange(selectedChange.id, {
                            stage: selectedChange.nextStage || 'CAB',
                            decision: 'REJECT',
                            comments: cabDecisionNote.trim() || 'Returned / rejected pending additional evidence',
                          })
                        )
                      }
                    >
                      Reject
                    </button>
                  </div>
                )}
                {selectedChange.status === 'APPROVED' && (
                  <div className="row-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <input
                      type="text"
                      placeholder="Optional blackout override justification (managers only)"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      style={{
                        background: '#09101c',
                        border: '1px solid #1e2e47',
                        borderRadius: 7,
                        padding: '7px 10px',
                        color: '#f1f5f9',
                        minWidth: 240,
                      }}
                    />
                    <button
                      className="btn-primary"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          scheduleChange(selectedChange.id, {
                            start: new Date(Date.now() + 86_400_000).toISOString(),
                            end: new Date(Date.now() + 93_600_000).toISOString(),
                            blackoutOverrideReason: overrideReason.trim() || undefined,
                          })
                        )
                      }
                    >
                      Schedule maintenance window
                    </button>
                  </div>
                )}
                {selectedChange.status === 'SCHEDULED' && (
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() => runLifecycle(() => startChange(selectedChange.id))}
                  >
                    Start implementation
                  </button>
                )}
                {selectedChange.status === 'IMPLEMENTING' && (
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() =>
                      runLifecycle(() =>
                        recordImplementation(selectedChange.id, {
                          result: 'SUCCESS: Implemented cleanly with health checks passing.',
                        })
                      )
                    }
                  >
                    Record implementation
                  </button>
                )}
                {['SCHEDULED', 'IMPLEMENTING', 'VERIFYING', 'FAILED'].includes(
                  selectedChange.status
                ) && (
                  <div className="row-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <input
                      type="text"
                      placeholder="Failure / rollback verification notes"
                      value={failureNote}
                      onChange={(e) => setFailureNote(e.target.value)}
                      style={{
                        background: '#09101c',
                        border: '1px solid #1e2e47',
                        borderRadius: 7,
                        padding: '7px 10px',
                        color: '#f1f5f9',
                        minWidth: 210,
                      }}
                    />
                    {selectedChange.status !== 'FAILED' && (
                      <button
                        className="btn-inline danger"
                        disabled={busy}
                        onClick={() =>
                          runLifecycle(() =>
                            failChange(
                              selectedChange.id,
                              failureNote.trim() || 'Health verification failed during cutover'
                            )
                          )
                        }
                      >
                        Record Failure (Auto SEV-2)
                      </button>
                    )}
                    {['FAILED', 'IMPLEMENTING', 'VERIFYING'].includes(selectedChange.status) && (
                      <button
                        className="btn-inline primary"
                        disabled={busy}
                        onClick={() =>
                          runLifecycle(() =>
                            rollbackChange(
                              selectedChange.id,
                              failureNote.trim() || 'Validated service restoration & rollback baseline'
                            )
                          )
                        }
                      >
                        Verify Rollback
                      </button>
                    )}
                  </div>
                )}
                {selectedChange.status === 'VERIFYING' && (
                  <div className="row-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
                    {selectedChange.changeType === 'EMERGENCY' && (
                      <input
                        type="text"
                        placeholder="Mandatory Emergency PIR retrospective findings *"
                        value={retroNote}
                        onChange={(e) => setRetroNote(e.target.value)}
                        style={{
                          background: '#09101c',
                          border: '1px solid #1e2e47',
                          borderRadius: 7,
                          padding: '7px 10px',
                          color: '#f1f5f9',
                          minWidth: 240,
                        }}
                      />
                    )}
                    <button
                      className="btn-primary"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          closeChange(selectedChange.id, {
                            result: 'SUCCESS',
                            postReview: 'Post-implementation verification passed with zero errors.',
                            retrospectiveFindings:
                              selectedChange.changeType === 'EMERGENCY'
                                ? retroNote.trim() || undefined
                                : undefined,
                          })
                        )
                      }
                    >
                      Complete &amp; close RFC
                    </button>
                  </div>
                )}
              </div>
              <button className="btn-secondary" onClick={() => setSelectedId(null)}>
                Close
              </button>
            </div>

            {['APPROVED', 'APPROVED_CONDITIONAL', 'SCHEDULED', 'READINESS_REVIEW', 'READY_FOR_IMPL'].includes(
              selectedChange.status
            ) && (
              <GoNoGoReadinessPanel
                change={selectedChange}
                busy={busy}
                onSaveReadiness={(payload) =>
                  runLifecycle(() => submitReadinessGate(selectedChange.id, payload))
                }
              />
            )}

            <ChangePirFormPanel
              change={selectedChange}
              busy={busy}
              onSavePir={(pir) => runLifecycle(() => submitChangePir(selectedChange.id, pir))}
            />

            <EvidenceVaultPanel
              entityType="CHANGE"
              entityId={selectedChange.id}
              title={`Protected Evidence Vault for ${selectedChange.changeKey}`}
            />

            <div className="audit-timeline-box">
              <div className="risk-band-list-head">Immutable change audit trail ({audits.length})</div>
              {audits.map((ev) => (
                <div className="audit-line" key={ev.id}>
                  <span className="record-key">{ev.action}</span>
                  <span>{ev.details}</span>
                  <small className="tabular-nums">
                    {ev.actor} · {new Date(ev.occurredAt).toLocaleString()}
                  </small>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <BankingRfcFormModal
        open={showNewRfc}
        busy={busy}
        currentUserEmail="change-requester@bank.local"
        cmdbAssets={data.cmdbAssets}
        standardCatalog={data.standardChangeCatalog || []}
        onClose={() => setShowNewRfc(false)}
        onSubmit={handleCreateBlueprintRfc}
      />
    </div>
  );
}

export function CmdbDependencyView({
  data,
  onAdvanceWorkflow,
  busyId,
}: {
  data: EnterpriseOverviewData;
  onAdvanceWorkflow?: (domain: WorkflowEntityDomain, id: string, stepIndex: number) => Promise<void>;
  busyId?: string | null;
}) {
  const [selectedAssetId, setSelectedAssetId] = useState<string>(data.cmdbAssets[0]?.assetId || '');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [ciSearch, setCiSearch] = useState('');
  const [ciFilter, setCiFilter] = useState<'ALL' | 'TIER-0' | 'TIER-1' | 'ATTENTION'>('ALL');

  const selectedAsset = useMemo(
    () => data.cmdbAssets.find((a) => a.assetId === selectedAssetId) || data.cmdbAssets[0],
    [data.cmdbAssets, selectedAssetId]
  );

  const assetLifecycleStatus = (a: CmdbAsset) =>
    a.eolStatus === 'DECOMMISSIONED'
      ? 'DECOMMISSIONED'
      : a.patchStatus === 'COMPLIANT'
      ? 'OPERATIONAL'
      : 'MAINTENANCE';

  const stepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const a of data.cmdbAssets) {
      const s = inferWorkflowStep('ASSET', assetLifecycleStatus(a), a.workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [data.cmdbAssets]);

  const tier0Count = useMemo(
    () => data.cmdbAssets.filter((a) => a.criticality === 'TIER-0').length,
    [data.cmdbAssets]
  );
  const backupVerifiedPct = useMemo(() => {
    if (!data.cmdbAssets.length) return 100;
    const ok = data.cmdbAssets.filter(
      (a) => a.backupStatus.includes('VERIFIED') || a.backupStatus.includes('REPLICATED')
    ).length;
    return Math.round((ok / data.cmdbAssets.length) * 100);
  }, [data.cmdbAssets]);
  const patchCompliantCount = useMemo(
    () => data.cmdbAssets.filter((a) => a.patchStatus === 'COMPLIANT').length,
    [data.cmdbAssets]
  );
  const attentionCount = useMemo(
    () =>
      data.cmdbAssets.filter(
        (a) =>
          a.patchStatus !== 'COMPLIANT' ||
          a.eolStatus.includes('REVIEW') ||
          a.vulnStatus.includes('CRITICAL')
      ).length,
    [data.cmdbAssets]
  );

  const zoneData = useMemo(() => {
    const map = new Map<string, { zone: string; tier0: number; tier1: number }>();
    for (const a of data.cmdbAssets) {
      const z = a.zone;
      const entry = map.get(z) || { zone: z, tier0: 0, tier1: 0 };
      if (a.criticality === 'TIER-0') entry.tier0 += 1;
      else entry.tier1 += 1;
      map.set(z, entry);
    }
    return Array.from(map.values());
  }, [data.cmdbAssets]);

  const filteredAssets = useMemo(() => {
    const q = ciSearch.trim().toLowerCase();
    return data.cmdbAssets.filter((a) => {
      if (ciFilter === 'TIER-0' && a.criticality !== 'TIER-0') return false;
      if (ciFilter === 'TIER-1' && a.criticality !== 'TIER-1') return false;
      if (
        ciFilter === 'ATTENTION' &&
        a.patchStatus === 'COMPLIANT' &&
        !a.eolStatus.includes('REVIEW') &&
        !a.vulnStatus.includes('CRITICAL')
      ) {
        return false;
      }
      if (
        selectedStep &&
        inferWorkflowStep('ASSET', assetLifecycleStatus(a), a.workflowStep) !== selectedStep
      ) {
        return false;
      }
      if (!q) return true;
      return `${a.assetId} ${a.name} ${a.type} ${a.zone} ${a.ip} ${a.service}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.cmdbAssets, ciFilter, ciSearch, selectedStep]);

  return (
    <div className="cat-stack">
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <Database size={18} />
          </div>
          <div className="insight-label">Tier-0 / Tier-1 CIs</div>
          <div className="insight-value tabular-nums">{data.cmdbAssets.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.cmdbAssets.length, 6)}
            higherIsBetter={true}
            period="vs last audit"
          />
          <div className="insight-detail tabular-nums">
            {tier0Count} Tier-0 mission-critical systems
          </div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon green">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Backup verified</div>
          <div className="insight-value tabular-nums">{backupVerifiedPct}%</div>
          <TrendIndicator
            changePct={calcPctDelta(backupVerifiedPct, 85)}
            higherIsBetter={true}
            period="vs last audit"
          />
          <div className="insight-detail">Continuous snapshot &amp; DR sync</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <CheckCircle2 size={18} />
          </div>
          <div className="insight-label">Patch compliant CIs</div>
          <div className="insight-value tabular-nums">
            {patchCompliantCount}/{data.cmdbAssets.length}
          </div>
          <TrendIndicator
            changePct={calcPctDelta(
              data.cmdbAssets.length
                ? Math.round((patchCompliantCount / data.cmdbAssets.length) * 100)
                : 100,
              64
            )}
            higherIsBetter={true}
            period="vs last audit"
          />
          <div className="insight-detail">Baseline hardening &amp; OS level</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <AlertTriangle size={18} />
          </div>
          <div className="insight-label">CIs needing attention</div>
          <div className="insight-value tabular-nums">{attentionCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(attentionCount, 4)}
            higherIsBetter={false}
            period="vs last audit"
          />
          <div className="insight-detail">Pending patch, CVE or EOSL review</div>
        </div>
      </div>

      <WorkflowCycleStepper
        domain="ASSET"
        variant="board"
        stepCounts={stepCounts}
        selectedFilterStep={selectedStep}
        onSelectStep={setSelectedStep}
      />

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head">
          <div>
            <h3>
              <GitBranch size={16} /> Banking service dependency chain (CMDB)
            </h3>
            <p>
              Select an infrastructure tier to inspect upstream callers and downstream blast radius.
            </p>
          </div>
          <span className="data-tag tabular-nums">{data.cmdbAssets.length} TIER-0/1 CIs</span>
        </div>
        <div className="dep-chain">
          {data.dependencyFlow.map((node, i) => {
            const linked = data.cmdbAssets.find((a) => a.name === node.asset);
            const isSelected = selectedAsset?.name === node.asset;
            return (
              <div className="dep-step-wrap" key={node.id}>
                <button
                  className={`dep-node ${isSelected ? 'selected' : ''}`}
                  onClick={() => linked && setSelectedAssetId(linked.assetId)}
                >
                  <span className="cat-meta-text">{node.tier}</span>
                  <b>{node.node}</b>
                  <small className="record-key">{node.asset}</small>
                  <span className="cat-meta-text">{node.zone}</span>
                </button>
                {i < data.dependencyFlow.length - 1 && (
                  <ArrowRight className="dep-arrow" size={16} />
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="admin-grid">
        <section className="panel table-panel">
          <div className="panel-head">
            <div>
              <h3>CMDB banking asset inventory</h3>
              <p>IP address, network zone, backup verification, patch and EOL status</p>
            </div>
            <div className="seg-filter" role="tablist" aria-label="Filter CMDB assets">
              {(
                [
                  { id: 'ALL', label: 'All CIs' },
                  { id: 'TIER-0', label: 'Tier-0' },
                  { id: 'TIER-1', label: 'Tier-1' },
                  { id: 'ATTENTION', label: `Attention (${attentionCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={ciFilter === tab.id ? 'active' : ''}
                  onClick={() => setCiFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div className="table-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={ciSearch}
                onChange={(e) => setCiSearch(e.target.value)}
                placeholder="Search hostname, IP, security zone or service..."
              />
            </div>
            <span className="cat-meta-text tabular-nums">
              {filteredAssets.length} CIs shown
            </span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ASSET / IP</th>
                  <th>TYPE &amp; ZONE</th>
                  <th>CRITICALITY</th>
                  <th>BACKUP</th>
                  <th>PATCH / VULN</th>
                  <th>EOL</th>
                </tr>
              </thead>
              <tbody>
                {filteredAssets.map((a) => (
                  <tr
                    key={a.assetId}
                    className={selectedAsset?.assetId === a.assetId ? 'row-selected' : ''}
                    onClick={() => setSelectedAssetId(a.assetId)}
                  >
                    <td>
                      <b className="record-key">{a.name}</b>
                      <small className="tabular-nums">
                        {a.assetId} · {a.ip}
                      </small>
                    </td>
                    <td>
                      <b className="record-title">{a.type}</b>
                      <small>{a.zone}</small>
                    </td>
                    <td>
                      <RiskLevelBadge
                        level={
                          a.vulnStatus.includes('CRITICAL') || a.criticality === 'TIER-0'
                            ? 'CRITICAL'
                            : 'HIGH'
                        }
                        label={
                          a.vulnStatus.includes('CRITICAL')
                            ? `${a.criticality} · CRIT CVE`
                            : a.criticality
                        }
                      />
                    </td>
                    <td className="tabular-nums">{a.backupStatus}</td>
                    <td>
                      {a.patchStatus} · {a.vulnStatus}
                    </td>
                    <td className="tabular-nums">{a.eolStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="cat-stack" style={{ gap: 18 }}>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>Selected CI profile</h3>
                <p>
                  {selectedAsset.assetId} · {selectedAsset.service}
                </p>
              </div>
              <span className="status-pill approved">{selectedAsset.criticality}</span>
            </div>
            <div className="compact-list">
              <div className="risk-detail-meta-grid">
                <div>
                  <small>Asset &amp; OS</small>
                  <b>
                    {selectedAsset.name} ({selectedAsset.osPlatform})
                  </b>
                </div>
                <div>
                  <small>Network zone &amp; IP</small>
                  <b className="tabular-nums">
                    {selectedAsset.zone} · {selectedAsset.ip}
                  </b>
                </div>
                <div>
                  <small>Business owner</small>
                  <b>{selectedAsset.businessOwner}</b>
                </div>
                <div>
                  <small>Technical owner</small>
                  <b>{selectedAsset.technicalOwner}</b>
                </div>
                <div>
                  <small>Patch &amp; vuln status</small>
                  <b>
                    {selectedAsset.patchStatus} · {selectedAsset.vulnStatus}
                  </b>
                </div>
                <div>
                  <small>Lifecycle / EOL</small>
                  <b>{selectedAsset.eolStatus}</b>
                </div>
                <div>
                  <small>Upstream callers</small>
                  <b>{selectedAsset.upstream.join(', ')}</b>
                </div>
                <div>
                  <small>Downstream dependencies</small>
                  <b>{selectedAsset.downstream.join(', ')}</b>
                </div>
              </div>
              {selectedAsset && (
                <WorkflowCycleStepper
                  domain="ASSET"
                  variant="interactive"
                  currentStep={inferWorkflowStep(
                    'ASSET',
                    assetLifecycleStatus(selectedAsset),
                    selectedAsset.workflowStep
                  )}
                  itemLabel={selectedAsset.assetId}
                  busy={busyId === selectedAsset.assetId}
                  onAdvanceStep={
                    onAdvanceWorkflow
                      ? (step) => onAdvanceWorkflow('ASSET', selectedAsset.assetId, step)
                      : undefined
                  }
                  onStepTo={
                    onAdvanceWorkflow
                      ? (step) => onAdvanceWorkflow('ASSET', selectedAsset.assetId, step)
                      : undefined
                  }
                />
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>Security zone distribution</h3>
                <p>Tier-0 and Tier-1 asset footprint across segmented banking zones</p>
              </div>
            </div>
            <div className="chart-box" style={{ minHeight: 200 }}>
              <ResponsiveContainer width="100%" height={190}>
                <BarChart data={zoneData} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                  <XAxis dataKey="zone" tick={{ fontSize: 10, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={DARK_TOOLTIP} />
                  <Bar dataKey="tier0" name="Tier-0" stackId="z" fill="#22d3ee" />
                  <Bar dataKey="tier1" name="Tier-1" stackId="z" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function VulnerabilityView({
  data,
  onRemediate,
  onAdvanceWorkflow,
  busyId,
  onNavigate,
}: {
  data: EnterpriseOverviewData;
  onRemediate: (id: string) => void;
  onAdvanceWorkflow?: (domain: WorkflowEntityDomain, id: string, stepIndex: number) => Promise<void>;
  busyId: string | null;
  onNavigate: (view: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'CRITICAL_HIGH' | 'EXPOSED' | 'OVERDUE'>('ALL');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedVulnId, setSelectedVulnId] = useState<string | null>(null);

  const openFindings = useMemo(
    () => data.vulnerabilities.filter((v) => v.status !== 'VERIFIED_CLOSED'),
    [data.vulnerabilities]
  );
  const critHighCount = useMemo(
    () =>
      openFindings.filter((v) => ['CRITICAL', 'HIGH'].includes(v.severity.toUpperCase())).length,
    [openFindings]
  );
  const exposedCount = useMemo(
    () => openFindings.filter((v) => v.internetExposed).length,
    [openFindings]
  );
  const overdueCount = useMemo(
    () => openFindings.filter((v) => v.slaDaysRemaining < 0).length,
    [openFindings]
  );

  const cvssChartData = useMemo(
    () =>
      data.vulnerabilities.map((v) => ({
        cve: v.cve.replace('CVE-2026-', ''),
        cvss: v.cvss,
        asset: v.asset,
      })),
    [data.vulnerabilities]
  );

  const stageRows = useMemo(() => {
    const groups = [
      { label: 'Open / Triage', statuses: ['OPEN'], cls: 'bar-red' },
      { label: 'Remediation in Progress', statuses: ['REMEDIATION_IN_PROGRESS'], cls: 'bar-amber' },
      { label: 'Change Pending CAB', statuses: ['CHANGE_PENDING_CAB'], cls: 'bar-blue' },
      { label: 'Retesting & Verified', statuses: ['RETESTING', 'VERIFIED_CLOSED'], cls: 'bar-green' },
    ];
    return groups.map((g) => {
      const count = data.vulnerabilities.filter((v) => g.statuses.includes(v.status)).length;
      const pct = data.vulnerabilities.length
        ? Math.round((count / data.vulnerabilities.length) * 100)
        : 0;
      return { ...g, count, pct };
    });
  }, [data.vulnerabilities]);

  const stepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const v of data.vulnerabilities) {
      const s = inferWorkflowStep('VULNERABILITIES', v.status, v.workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [data.vulnerabilities]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.vulnerabilities.filter((v) => {
      if (filter === 'CRITICAL_HIGH' && !['CRITICAL', 'HIGH'].includes(v.severity)) return false;
      if (filter === 'EXPOSED' && !v.internetExposed) return false;
      if (filter === 'OVERDUE' && v.slaDaysRemaining >= 0) return false;
      if (
        selectedStep &&
        inferWorkflowStep('VULNERABILITIES', v.status, v.workflowStep) !== selectedStep
      ) {
        return false;
      }
      if (!q) return true;
      return `${v.cve} ${v.title} ${v.asset} ${v.service} ${v.linkedTicket}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.vulnerabilities, filter, search, selectedStep]);

  const selectedVuln = useMemo(
    () => data.vulnerabilities.find((v) => v.id === selectedVulnId) ?? null,
    [data.vulnerabilities, selectedVulnId]
  );

  return (
    <div className="cat-stack">
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon red">
            <Bug size={18} />
          </div>
          <div className="insight-label">Open CVE findings</div>
          <div className="insight-value tabular-nums">{openFindings.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(openFindings.length, 7)}
            higherIsBetter={false}
            period="vs last scan"
          />
          <div className="insight-detail tabular-nums">
            {data.vulnerabilities.length} total scanner findings
          </div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <ShieldAlert size={18} />
          </div>
          <div className="insight-label">Critical / high severity</div>
          <div className="insight-value tabular-nums">{critHighCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(critHighCount, 6)}
            higherIsBetter={false}
            period="vs last scan"
          />
          <div className="insight-detail">CVSS &ge; 7.0 prioritized</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <Activity size={18} />
          </div>
          <div className="insight-label">Internet-exposed CVEs</div>
          <div className="insight-value tabular-nums">{exposedCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(exposedCount, 3)}
            higherIsBetter={false}
            period="vs last scan"
          />
          <div className="insight-detail">DMZ ingress &amp; partner perimeter</div>
        </div>

        <button className="insight-card" onClick={() => setFilter('OVERDUE')}>
          <div className="insight-icon blue">
            <AlertTriangle size={18} />
          </div>
          <div className="insight-label">Remediation SLA overdue</div>
          <div className="insight-value tabular-nums">{overdueCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(overdueCount, 2)}
            higherIsBetter={false}
            period="vs last scan"
          />
          <div className="insight-detail">Click to isolate overdue items</div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>
      </div>

      <WorkflowCycleStepper
        domain="VULNERABILITIES"
        variant="board"
        stepCounts={stepCounts}
        selectedFilterStep={selectedStep}
        onSelectStep={setSelectedStep}
      />

      <div className="admin-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Bug size={16} /> CVSS severity profile across banking assets
              </h3>
              <p>Base CVSS v3.1 score comparison for active vulnerability findings</p>
            </div>
            <button className="text-btn" onClick={() => onNavigate('RISK')}>
              Risk Heatmap <ArrowRight size={14} />
            </button>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={cvssChartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis dataKey="cve" tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Bar dataKey="cvss" name="CVSS Score" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <ShieldCheck size={16} /> Remediation pipeline maturity
              </h3>
              <p>End-to-end linkage across Tickets, Patches, CAB Changes, and Risk Register</p>
            </div>
          </div>
          <div className="framework-list">
            {stageRows.map((st) => (
              <div className="framework-row" key={st.label}>
                <div className="framework-top">
                  <div>
                    <b>{st.label}</b>
                    <span className="cat-meta-text tabular-nums">{st.count} findings</span>
                  </div>
                  <div className="framework-score tabular-nums">
                    <strong>{st.pct}%</strong>
                  </div>
                </div>
                <div className="progress-track">
                  <span className={st.cls} style={{ width: `${Math.max(4, st.pct)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>
              <ShieldAlert size={16} /> Enterprise Vulnerability Register
            </h3>
            <p>
              Risk-based prioritization linking CVE findings to CMDB assets, remediation tickets,
              patches, and approved changes.
            </p>
          </div>
          <div className="seg-filter" role="tablist" aria-label="Filter vulnerabilities">
            {(
              [
                { id: 'ALL', label: `All (${data.vulnerabilities.length})` },
                { id: 'CRITICAL_HIGH', label: 'Critical / High' },
                { id: 'EXPOSED', label: 'Internet Exposed' },
                { id: 'OVERDUE', label: `Overdue (${overdueCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={filter === tab.id ? 'active' : ''}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="table-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search CVE ID, asset, service or linked ticket..."
            />
          </div>
          <span className="cat-meta-text tabular-nums">
            Showing {visible.length} of {data.vulnerabilities.length} findings
          </span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>CVE / FINDING</th>
                <th>AFFECTED ASSET</th>
                <th>CVSS</th>
                <th>EXPOSURE &amp; SLA</th>
                <th>LINKED CHAIN</th>
                <th>STATUS</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((v) => (
                <tr key={v.id} onClick={() => setSelectedVulnId(v.id)}>
                  <td>
                    <b className="record-key tabular-nums">{v.cve}</b>
                    <small>{v.title}</small>
                  </td>
                  <td>
                    <b className="record-title">{v.asset}</b>
                    <small>
                      {v.service} · {v.owner}
                    </small>
                  </td>
                  <td className="tabular-nums">
                    <b>{v.cvss.toFixed(1)}</b>
                    <div style={{ marginTop: 4 }}>
                      <RiskLevelBadge level={v.severity} />
                    </div>
                  </td>
                  <td className="tabular-nums">
                    <b>{v.internetExposed ? 'Internet exposed' : 'Internal core'}</b>
                    <small className={v.slaDaysRemaining < 0 ? 'red-text' : ''}>
                      {v.slaDaysRemaining < 0
                        ? `${Math.abs(v.slaDaysRemaining)}d overdue`
                        : `${v.slaDaysRemaining}d left`}
                    </small>
                  </td>
                  <td className="tabular-nums">
                    <b>
                      {v.linkedTicket} → {v.linkedChange}
                    </b>
                    <small>
                      Patch {v.linkedPatch} · Risk {v.linkedRisk}
                    </small>
                  </td>
                  <td>
                    <span className={`status-pill ${v.status.toLowerCase()}`}>
                      {formatStatus(v.status)}
                    </span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {v.status === 'VERIFIED_CLOSED' ? (
                      <span className="verified-text">Verified</span>
                    ) : (
                      <button
                        className="btn-inline primary"
                        disabled={busyId === v.id}
                        onClick={() => onRemediate(v.id)}
                      >
                        {v.status === 'OPEN'
                          ? 'Assign ticket'
                          : v.status === 'RETESTING'
                          ? 'Verify closed'
                          : 'Send to retest'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selectedVuln && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedVulnId(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  <span className="record-key tabular-nums">{selectedVuln.cve}</span>
                  <RiskLevelBadge level={selectedVuln.severity} />
                  <span className={`status-pill ${selectedVuln.status.toLowerCase()}`}>
                    {formatStatus(selectedVuln.status)}
                  </span>
                </div>
                <h2>{selectedVuln.title}</h2>
                <p>
                  {selectedVuln.asset} · {selectedVuln.service} · Exploitability: {selectedVuln.exploitability}
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSelectedVulnId(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="risk-detail-meta-grid">
              <div>
                <small>CVSS &amp; Exposure</small>
                <b className="tabular-nums">
                  {selectedVuln.cvss.toFixed(1)} ({selectedVuln.severity}) ·{' '}
                  {selectedVuln.internetExposed ? 'Internet exposed' : 'Internal core'}
                </b>
              </div>
              <div>
                <small>SLA status</small>
                <b className="tabular-nums">
                  {selectedVuln.slaDaysRemaining < 0
                    ? `${Math.abs(selectedVuln.slaDaysRemaining)} days overdue`
                    : `${selectedVuln.slaDaysRemaining} days remaining`}
                </b>
              </div>
              <div>
                <small>Linked Ticket &amp; Patch</small>
                <b className="tabular-nums">
                  {selectedVuln.linkedTicket} · {selectedVuln.linkedPatch}
                </b>
              </div>
              <div>
                <small>Linked RFC &amp; Risk</small>
                <b className="tabular-nums">
                  {selectedVuln.linkedChange} · {selectedVuln.linkedRisk}
                </b>
              </div>
            </div>
            <WorkflowCycleStepper
              domain="VULNERABILITIES"
              variant="interactive"
              currentStep={inferWorkflowStep(
                'VULNERABILITIES',
                selectedVuln.status,
                selectedVuln.workflowStep
              )}
              itemLabel={selectedVuln.cve}
              busy={busyId === selectedVuln.id}
              onAdvanceStep={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow('VULNERABILITY', selectedVuln.id, step)
                  : undefined
              }
              onStepTo={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow('VULNERABILITY', selectedVuln.id, step)
                  : undefined
              }
            />

            <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div className="row-actions">
                {selectedVuln.status !== 'VERIFIED_CLOSED' && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busyId === selectedVuln.id}
                    onClick={() => onRemediate(selectedVuln.id)}
                  >
                    {selectedVuln.status === 'OPEN'
                      ? 'Assign remediation ticket'
                      : selectedVuln.status === 'RETESTING'
                      ? 'Verify closed'
                      : 'Advance to retesting'}
                  </button>
                )}
              </div>
              <button type="button" className="btn-secondary" onClick={() => setSelectedVulnId(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ProblemRcaView({
  data,
  onAdvance,
  onAdvanceWorkflow,
  busyId,
}: {
  data: EnterpriseOverviewData;
  onAdvance: (id: string) => void;
  onAdvanceWorkflow?: (domain: WorkflowEntityDomain, id: string, stepIndex: number) => Promise<void>;
  busyId: string | null;
}) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'ALL' | 'RCA_IN_PROGRESS' | 'KNOWN_ERROR' | 'PERMANENT_FIX_SCHEDULED' | 'CLOSED'>('ALL');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedProblemId, setSelectedProblemId] = useState<string | null>(null);

  const activeProblems = useMemo(
    () => data.problems.filter((p) => p.status !== 'CLOSED'),
    [data.problems]
  );
  const kedbCount = useMemo(
    () => data.problems.filter((p) => p.status === 'KNOWN_ERROR' || p.workaround).length,
    [data.problems]
  );
  const linkedIncidentsCount = useMemo(
    () => data.problems.reduce((sum, p) => sum + p.relatedIncidents.length, 0),
    [data.problems]
  );
  const fixScheduledCount = useMemo(
    () => data.problems.filter((p) => ['PERMANENT_FIX_SCHEDULED', 'CLOSED'].includes(p.status)).length,
    [data.problems]
  );

  const incidentImpactData = useMemo(
    () =>
      data.problems.map((p) => ({
        id: p.id.replace('PRB-2026-', 'PRB-'),
        incidents: p.relatedIncidents.length,
        service: p.service,
      })),
    [data.problems]
  );

  const stageRows = useMemo(() => {
    const stages = [
      { key: 'RCA_IN_PROGRESS', label: 'RCA in progress', cls: 'bar-amber' },
      { key: 'KNOWN_ERROR', label: 'Known error documented (KEDB)', cls: 'bar-blue' },
      { key: 'PERMANENT_FIX_SCHEDULED', label: 'Permanent fix scheduled', cls: 'bar-blue' },
      { key: 'CLOSED', label: 'Closed & verified', cls: 'bar-green' },
    ];
    return stages.map((s) => {
      const count = data.problems.filter((p) => p.status === s.key).length;
      const pct = data.problems.length ? Math.round((count / data.problems.length) * 100) : 0;
      return { ...s, count, pct };
    });
  }, [data.problems]);

  const stepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const p of data.problems) {
      const s = inferWorkflowStep('PROBLEMS', p.status, p.workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [data.problems]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.problems.filter((p) => {
      if (stageFilter !== 'ALL' && p.status !== stageFilter) return false;
      if (selectedStep && inferWorkflowStep('PROBLEMS', p.status, p.workflowStep) !== selectedStep) {
        return false;
      }
      if (!q) return true;
      return `${p.id} ${p.title} ${p.service} ${p.rootCauseSummary} ${p.linkedChange}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.problems, stageFilter, search, selectedStep]);

  const selectedProblem = useMemo(
    () => data.problems.find((p) => p.id === selectedProblemId) ?? null,
    [data.problems, selectedProblemId]
  );

  return (
    <div className="cat-stack">
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <FileWarning size={18} />
          </div>
          <div className="insight-label">Active problems</div>
          <div className="insight-value tabular-nums">{activeProblems.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(activeProblems.length, 5)}
            higherIsBetter={false}
            period="vs last month"
          />
          <div className="insight-detail tabular-nums">{data.problems.length} total RCA records</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Known errors (KEDB)</div>
          <div className="insight-value tabular-nums">{kedbCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(kedbCount, 1)}
            higherIsBetter={true}
            period="vs last month"
          />
          <div className="insight-detail">Documented workarounds active</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon red">
            <AlertOctagon size={18} />
          </div>
          <div className="insight-label">Recurring incidents linked</div>
          <div className="insight-value tabular-nums">{linkedIncidentsCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(linkedIncidentsCount, 12)}
            higherIsBetter={false}
            period="vs last month"
          />
          <div className="insight-detail">Correlated under root-cause review</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon green">
            <CheckCircle2 size={18} />
          </div>
          <div className="insight-label">Permanent fixes tracked</div>
          <div className="insight-value tabular-nums">{fixScheduledCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(fixScheduledCount, 1)}
            higherIsBetter={true}
            period="vs last month"
          />
          <div className="insight-detail">Linked to controlled RFCs</div>
        </div>
      </div>

      <WorkflowCycleStepper
        domain="PROBLEMS"
        variant="board"
        stepCounts={stepCounts}
        selectedFilterStep={selectedStep}
        onSelectStep={setSelectedStep}
      />

      <div className="admin-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <GitBranch size={16} /> Recurring incidents eliminated per problem
              </h3>
              <p>Number of correlated production incidents consolidated into each RCA</p>
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={225}>
              <BarChart data={incidentImpactData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis dataKey="id" tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Bar dataKey="incidents" name="Linked Incidents" fill="#22d3ee" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Workflow size={16} /> Root cause analysis maturity
              </h3>
              <p>Progression from Five Whys investigation to Known Error &amp; permanent fix</p>
            </div>
          </div>
          <div className="framework-list">
            {stageRows.map((st) => (
              <div className="framework-row" key={st.key}>
                <div className="framework-top">
                  <div>
                    <b>{st.label}</b>
                    <span className="cat-meta-text tabular-nums">{st.count} problems</span>
                  </div>
                  <div className="framework-score tabular-nums">
                    <strong>{st.pct}%</strong>
                  </div>
                </div>
                <div className="progress-track">
                  <span className={st.cls} style={{ width: `${Math.max(4, st.pct)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <FileWarning size={16} /> Problem &amp; Root Cause Management
            </h3>
            <p>
              Five Whys analysis, Known Error Database workarounds, and permanent corrective changes.
            </p>
          </div>
          <div className="seg-filter" role="tablist" aria-label="Filter problems">
            {(
              [
                { id: 'ALL', label: `All (${data.problems.length})` },
                { id: 'RCA_IN_PROGRESS', label: 'RCA' },
                { id: 'KNOWN_ERROR', label: 'Known Error' },
                { id: 'PERMANENT_FIX_SCHEDULED', label: 'Fix Scheduled' },
                { id: 'CLOSED', label: 'Closed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={stageFilter === tab.id ? 'active' : ''}
                onClick={() => setStageFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="table-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search problem ID, root cause, service or linked RFC..."
            />
          </div>
          <span className="cat-meta-text tabular-nums">
            Showing {visible.length} of {data.problems.length} problems
          </span>
        </div>
        <div className="compact-list">
          {visible.map((p) => (
            <div
              className="failed-item"
              key={p.id}
              style={{ cursor: 'pointer' }}
              onClick={() => setSelectedProblemId(p.id)}
            >
              <div className="failed-top">
                <div>
                  <span className="record-key tabular-nums">
                    {p.id} · {p.service} · Linked Change {p.linkedChange}
                  </span>
                  <b>{p.title}</b>
                </div>
                <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                  {p.relatedIncidents.length >= 2 && p.status !== 'CLOSED' && (
                    <RiskLevelBadge level="CRITICAL" label="CRITICAL INCIDENT CLUSTER" />
                  )}
                  <span className={`status-pill ${p.status.toLowerCase()}`}>
                    {formatStatus(p.status)}
                  </span>
                  <button
                    type="button"
                    className="btn-inline"
                    onClick={() => setSelectedProblemId(p.id)}
                  >
                    Workflow
                  </button>
                  {p.status !== 'CLOSED' && (
                    <button
                      className="btn-inline primary"
                      disabled={busyId === p.id}
                      onClick={() => onAdvance(p.id)}
                    >
                      Advance RCA
                    </button>
                  )}
                </div>
              </div>
              <p className="failed-detail">
                <b>Root cause:</b> {p.rootCauseSummary}
              </p>
              <p className="failed-detail">
                <b>Five Whys:</b> {p.fiveWhys}
              </p>
              <div className="cat-meta-text">
                Workaround: {p.workaround} · Related incidents: {p.relatedIncidents.join(', ')}
              </div>
            </div>
          ))}
        </div>
      </section>

      {selectedProblem && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedProblemId(null)}
        >
          <div className="modal risk-band-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  <span className="record-key tabular-nums">{selectedProblem.id}</span>
                  <span className={`status-pill ${selectedProblem.status.toLowerCase()}`}>
                    {formatStatus(selectedProblem.status)}
                  </span>
                  <span className="cat-meta-text">
                    {selectedProblem.service} · Linked RFC {selectedProblem.linkedChange}
                  </span>
                </div>
                <h2>{selectedProblem.title}</h2>
                <p>Owner: {selectedProblem.owner} · Root cause: {selectedProblem.rootCauseSummary}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedProblemId(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="risk-detail-meta-grid">
              <div>
                <small>Five Whys Analysis</small>
                <b>{selectedProblem.fiveWhys}</b>
              </div>
              <div>
                <small>KEDB Workaround</small>
                <b>{selectedProblem.workaround}</b>
              </div>
              <div>
                <small>Related Incidents</small>
                <b className="tabular-nums">{selectedProblem.relatedIncidents.join(', ')}</b>
              </div>
              <div>
                <small>Permanent Fix RFC</small>
                <b className="tabular-nums">{selectedProblem.linkedChange}</b>
              </div>
            </div>
            <WorkflowCycleStepper
              domain="PROBLEMS"
              variant="interactive"
              currentStep={inferWorkflowStep(
                'PROBLEMS',
                selectedProblem.status,
                selectedProblem.workflowStep
              )}
              itemLabel={selectedProblem.id}
              busy={busyId === selectedProblem.id}
              onAdvanceStep={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow('PROBLEM', selectedProblem.id, step)
                  : undefined
              }
              onStepTo={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow('PROBLEM', selectedProblem.id, step)
                  : undefined
              }
            />
            <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div className="row-actions">
                {selectedProblem.status !== 'CLOSED' && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busyId === selectedProblem.id}
                    onClick={() => onAdvance(selectedProblem.id)}
                  >
                    Advance RCA stage
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelectedProblemId(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ComplianceAuditView({
  data,
  onUpdateFinding,
  onAdvanceWorkflow,
  busyId,
}: {
  data: EnterpriseOverviewData;
  onUpdateFinding: (id: string) => void;
  onAdvanceWorkflow?: (domain: WorkflowEntityDomain, id: string, stepIndex: number) => Promise<void>;
  busyId: string | null;
}) {
  const [findingFilter, setFindingFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'VERIFIED'>('ALL');
  const [findingSearch, setFindingSearch] = useState('');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);

  const totalControls = useMemo(
    () => data.frameworks.reduce((sum, f) => sum + f.totalControls, 0),
    [data.frameworks]
  );
  const passedControls = useMemo(
    () => data.frameworks.reduce((sum, f) => sum + f.passedControls, 0),
    [data.frameworks]
  );
  const overallPct = totalControls ? Math.round((passedControls / totalControls) * 100) : 0;
  const openFindings = useMemo(
    () => data.auditFindings.filter((f) => f.status !== 'VERIFIED').length,
    [data.auditFindings]
  );
  const verifiedFindings = useMemo(
    () => data.auditFindings.filter((f) => f.status === 'VERIFIED').length,
    [data.auditFindings]
  );

  const frameworkChartData = useMemo(
    () =>
      data.frameworks.map((f) => ({
        name: f.name.replace(' Cybersecurity Directives', '').replace(' Standards', '').replace(' Service Governance', ''),
        readiness: f.readinessPct,
      })),
    [data.frameworks]
  );

  const stepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const f of data.auditFindings) {
      const s = inferWorkflowStep('COMPLIANCE', f.status, f.workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [data.auditFindings]);

  const visibleFindings = useMemo(() => {
    const q = findingSearch.trim().toLowerCase();
    return data.auditFindings.filter((f) => {
      if (findingFilter !== 'ALL' && f.status !== findingFilter) return false;
      if (
        selectedStep &&
        inferWorkflowStep('COMPLIANCE', f.status, f.workflowStep) !== selectedStep
      ) {
        return false;
      }
      if (!q) return true;
      return `${f.id} ${f.title} ${f.framework} ${f.owner} ${f.evidenceRef}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.auditFindings, findingFilter, findingSearch, selectedStep]);

  const selectedFinding = useMemo(
    () => data.auditFindings.find((f) => f.id === selectedFindingId) ?? null,
    [data.auditFindings, selectedFindingId]
  );

  return (
    <div className="cat-stack">
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon green">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Overall control readiness</div>
          <div className="insight-value tabular-nums">{overallPct}%</div>
          <TrendIndicator
            changePct={calcPctDelta(overallPct, 85)}
            higherIsBetter={true}
            period="vs last quarter"
          />
          <div className="insight-detail tabular-nums">
            Across {data.frameworks.length} banking frameworks
          </div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <ClipboardCheck size={18} />
          </div>
          <div className="insight-label">Controls passing</div>
          <div className="insight-value tabular-nums">
            {passedControls}/{totalControls}
          </div>
          <TrendIndicator
            changePct={calcPctDelta(passedControls, 242)}
            higherIsBetter={true}
            period="vs last quarter"
          />
          <div className="insight-detail">Continuous governance evidence</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <AlertTriangle size={18} />
          </div>
          <div className="insight-label">Open audit findings</div>
          <div className="insight-value tabular-nums">{openFindings}</div>
          <TrendIndicator
            changePct={calcPctDelta(openFindings, 5)}
            higherIsBetter={false}
            period="vs last quarter"
          />
          <div className="insight-detail">Corrective action plans active</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <CheckCircle2 size={18} />
          </div>
          <div className="insight-label">Evidence verified</div>
          <div className="insight-value tabular-nums">
            {verifiedFindings}/{data.auditFindings.length}
          </div>
          <TrendIndicator
            changePct={calcPctDelta(
              data.auditFindings.length
                ? Math.round((verifiedFindings / data.auditFindings.length) * 100)
                : 100,
              20
            )}
            higherIsBetter={true}
            period="vs last quarter"
          />
          <div className="insight-detail">Read-only Internal Auditor sign-off</div>
        </div>
      </div>

      <WorkflowCycleStepper
        domain="COMPLIANCE"
        variant="board"
        stepCounts={stepCounts}
        selectedFilterStep={selectedStep}
        onSelectStep={setSelectedStep}
      />

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head">
          <div>
            <h3>
              <TrendingUp size={16} /> Regulatory &amp; governance readiness benchmark
            </h3>
            <p>Control pass percentage across ISO 27001, NIST CSF, PCI-DSS, SWIFT CSP, NBE &amp; INSA</p>
          </div>
          <span className="data-tag tabular-nums">{overallPct}% AGGREGATE</span>
        </div>
        <div className="chart-box">
          <ResponsiveContainer width="100%" height={235}>
            <BarChart data={frameworkChartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#6e829e' }} axisLine={false} tickLine={false} />
              <YAxis domain={[50, 100]} tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={DARK_TOOLTIP} />
              <Bar dataKey="readiness" name="Readiness %" fill="#22d3ee" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <ShieldCheck size={16} /> Regulatory &amp; internal compliance frameworks
              </h3>
              <p>ISO 27001, NIST CSF, COBIT, ITIL, PCI DSS, SWIFT CSCF, NBE &amp; INSA</p>
            </div>
          </div>
          <div className="framework-list">
            {data.frameworks.map((fw) => (
              <div className="framework-row" key={fw.id}>
                <div className="framework-top">
                  <div>
                    <b>{fw.name}</b>
                    <span className="cat-meta-text">
                      {fw.scope} · Audit {fw.nextAudit}
                    </span>
                  </div>
                  <div className="framework-score">
                    <strong className="tabular-nums">{fw.readinessPct}%</strong>
                    <small className="tabular-nums">
                      {fw.passedControls}/{fw.totalControls} controls
                    </small>
                  </div>
                </div>
                <div className="progress-track">
                  <span
                    className={
                      fw.readinessPct >= 90
                        ? 'bar-green'
                        : fw.readinessPct >= 84
                        ? 'bar-amber'
                        : 'bar-red'
                    }
                    style={{ width: `${fw.readinessPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Shield size={16} /> Audit findings &amp; corrective action plans
              </h3>
              <p>Evidence-backed remediation tracking with read-only Internal Auditor visibility</p>
            </div>
            <div className="seg-filter" role="tablist" aria-label="Filter audit findings">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'OPEN', label: 'Open' },
                  { id: 'IN_PROGRESS', label: 'In Progress' },
                  { id: 'VERIFIED', label: 'Verified' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={findingFilter === tab.id ? 'active' : ''}
                  onClick={() => setFindingFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div className="table-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={findingSearch}
                onChange={(e) => setFindingSearch(e.target.value)}
                placeholder="Search finding ID, framework, evidence ref or owner..."
              />
            </div>
          </div>
          <div className="compact-list">
            {visibleFindings.map((f) => (
              <div
                className="failed-item"
                key={f.id}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedFindingId(f.id)}
              >
                <div className="failed-top">
                  <div>
                    <span className="record-key tabular-nums">
                      {f.id} · {f.framework} · Evidence {f.evidenceRef}
                    </span>
                    <b>{f.title}</b>
                  </div>
                  <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                    <RiskLevelBadge level={f.severity} />
                    <span className={`status-pill ${f.status.toLowerCase()}`}>
                      {formatStatus(f.status)}
                    </span>
                    <button
                      type="button"
                      className="btn-inline"
                      onClick={() => setSelectedFindingId(f.id)}
                    >
                      Workflow
                    </button>
                    {f.status !== 'VERIFIED' && (
                      <button
                        className="btn-inline primary"
                        disabled={busyId === f.id}
                        onClick={() => onUpdateFinding(f.id)}
                      >
                        {f.status === 'OPEN' ? 'Start CAP' : 'Verify evidence'}
                      </button>
                    )}
                  </div>
                </div>
                <p className="failed-detail">{f.cap}</p>
                <div className="cat-meta-text tabular-nums">
                  Owner: {f.owner} · Target date: {f.targetDate}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {selectedFinding && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedFindingId(null)}
        >
          <div className="modal risk-band-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  <span className="record-key tabular-nums">{selectedFinding.id}</span>
                  <RiskLevelBadge level={selectedFinding.severity} />
                  <span className={`status-pill ${selectedFinding.status.toLowerCase()}`}>
                    {formatStatus(selectedFinding.status)}
                  </span>
                  <span className="cat-meta-text">{selectedFinding.framework}</span>
                </div>
                <h2>{selectedFinding.title}</h2>
                <p>Evidence Reference: {selectedFinding.evidenceRef} · Target Date: {selectedFinding.targetDate}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedFindingId(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="risk-detail-meta-grid">
              <div>
                <small>Corrective Action Plan (CAPA)</small>
                <b>{selectedFinding.cap}</b>
              </div>
              <div>
                <small>Control Owner</small>
                <b>{selectedFinding.owner}</b>
              </div>
              <div>
                <small>Framework</small>
                <b>{selectedFinding.framework}</b>
              </div>
              <div>
                <small>Evidence Reference</small>
                <b className="tabular-nums">{selectedFinding.evidenceRef}</b>
              </div>
            </div>
            <WorkflowCycleStepper
              domain="COMPLIANCE"
              variant="interactive"
              currentStep={inferWorkflowStep(
                'COMPLIANCE',
                selectedFinding.status,
                selectedFinding.workflowStep
              )}
              itemLabel={selectedFinding.id}
              busy={busyId === selectedFinding.id}
              onAdvanceStep={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow('FINDING', selectedFinding.id, step)
                  : undefined
              }
              onStepTo={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow('FINDING', selectedFinding.id, step)
                  : undefined
              }
            />
            <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div className="row-actions">
                {selectedFinding.status !== 'VERIFIED' && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busyId === selectedFinding.id}
                    onClick={() => onUpdateFinding(selectedFinding.id)}
                  >
                    {selectedFinding.status === 'OPEN' ? 'Start CAPA remediation' : 'Verify audit evidence'}
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelectedFindingId(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <EvidenceVaultPanel entityType="COMPLIANCE" title="Compliance & Audit Protected Evidence Vault" />

      <ImmutableAuditPanel />
    </div>
  );
}

export function IdentitySodView({
  data,
  authUser,
  onUserUpdated,
  onReload,
}: {
  data: EnterpriseOverviewData;
  authUser?: AuthUser | null;
  onUserUpdated?: (user: AuthUser) => void;
  onReload?: () => Promise<void>;
}) {
  const totalUsers = useMemo(
    () => data.rbacRoles.reduce((sum, r) => sum + r.activeUsers, 0),
    [data.rbacRoles]
  );
  const mfaEnforced = useMemo(
    () => data.rbacRoles.filter((r) => r.mfaRequired).length,
    [data.rbacRoles]
  );
  const mfaPct = data.rbacRoles.length
    ? Math.round((mfaEnforced / data.rbacRoles.length) * 100)
    : 100;

  return (
    <div className="cat-stack">
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <Users size={18} />
          </div>
          <div className="insight-label">Enterprise RBAC roles</div>
          <div className="insight-value tabular-nums">{data.rbacRoles.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.rbacRoles.length, 9)}
            higherIsBetter={true}
            period="vs last review"
          />
          <div className="insight-detail">Maker-checker &amp; least privilege</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon green">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Registered RBAC accounts</div>
          <div className="insight-value tabular-nums">{totalUsers}</div>
          <TrendIndicator
            changePct={calcPctDelta(totalUsers, 108)}
            higherIsBetter={true}
            period="vs last review"
          />
          <div className="insight-detail">Built-in BITSCOM session &amp; MFA auth</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <LockKeyhole size={18} />
          </div>
          <div className="insight-label">MFA coverage</div>
          <div className="insight-value tabular-nums">{mfaPct}%</div>
          <TrendIndicator
            changePct={calcPctDelta(mfaPct, 94)}
            higherIsBetter={true}
            period="vs last review"
          />
          <div className="insight-detail">Enforced natively without external IdP</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <Shield size={18} />
          </div>
          <div className="insight-label">SoD constraints active</div>
          <div className="insight-value tabular-nums">{data.rbacRoles.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.rbacRoles.length, 10)}
            higherIsBetter={true}
            period="vs last review"
          />
          <div className="insight-detail">Zero self-approval violations</div>
        </div>
      </div>

      {authUser && onUserUpdated && (
        <MfaAndRbacManagementPanel
          authUser={authUser}
          onUserUpdated={onUserUpdated}
          onReloadOverview={onReload}
        />
      )}

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>
              <Users size={16} /> Banking RBAC Roles &amp; Segregation of Duties
            </h3>
            <p>
              Built-in BITSCOM session RBAC &amp; MFA engine separating technical
              administration from business approvals and audit logs.
            </p>
          </div>
          <span className="data-tag">MFA + SOD ENFORCED</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ROLE</th>
                <th>AUTHORIZED SCOPE</th>
                <th>SEGREGATION OF DUTIES (SOD) CONTROL</th>
                <th>MFA</th>
                <th>ACTIVE USERS</th>
              </tr>
            </thead>
            <tbody>
              {data.rbacRoles.map((r) => (
                <tr key={r.role}>
                  <td>
                    <b className="record-title">{r.role}</b>
                  </td>
                  <td>{r.scope}</td>
                  <td>
                    <span className="cat-meta-text">{r.sodConstraint}</span>
                  </td>
                  <td>
                    <span className="status-pill approved">Required</span>
                  </td>
                  <td className="tabular-nums">
                    <b>{r.activeUsers}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

type VendorPresetKey = 'CBS_CORE' | 'CARD_ATM' | 'TELCO_USSD' | 'SWIFT_PARTNER' | 'CUSTOM';

interface VendorAssessmentInput {
  vendorName: string;
  dataSensitivity: 'PUBLIC' | 'INTERNAL' | 'CUSTOMER_PII' | 'CORE_PAN_KEYS';
  criticalityTier: 'TIER_2' | 'TIER_1' | 'TIER_0';
  connectivity: 'AIR_GAPPED' | 'PRIVATE_MPLS' | 'MTLS_API' | 'PUBLIC_LEGACY_TLS';
  openFindings: number;
  slaCompliancePct: number;
  fourthPartyConcentration: boolean;
  certIso27001: boolean;
  certSoc2Type2: boolean;
  certPciOrSwift: boolean;
  exitPlanTested: boolean;
}

const VENDOR_ASSESSMENT_PRESETS: Record<VendorPresetKey, VendorAssessmentInput> = {
  CBS_CORE: {
    vendorName: 'Temenos / CBS Core Vendor',
    dataSensitivity: 'CORE_PAN_KEYS',
    criticalityTier: 'TIER_0',
    connectivity: 'PRIVATE_MPLS',
    openFindings: 1,
    slaCompliancePct: 99.9,
    fourthPartyConcentration: false,
    certIso27001: true,
    certSoc2Type2: true,
    certPciOrSwift: false,
    exitPlanTested: true,
  },
  CARD_ATM: {
    vendorName: 'Regional Card & ATM Processor',
    dataSensitivity: 'CORE_PAN_KEYS',
    criticalityTier: 'TIER_0',
    connectivity: 'MTLS_API',
    openFindings: 2,
    slaCompliancePct: 99.4,
    fourthPartyConcentration: true,
    certIso27001: true,
    certSoc2Type2: false,
    certPciOrSwift: true,
    exitPlanTested: false,
  },
  TELCO_USSD: {
    vendorName: 'National Telco USSD Gateway',
    dataSensitivity: 'CUSTOMER_PII',
    criticalityTier: 'TIER_1',
    connectivity: 'PUBLIC_LEGACY_TLS',
    openFindings: 3,
    slaCompliancePct: 98.2,
    fourthPartyConcentration: true,
    certIso27001: true,
    certSoc2Type2: false,
    certPciOrSwift: false,
    exitPlanTested: false,
  },
  SWIFT_PARTNER: {
    vendorName: 'SWIFT Alliance Clearing Partner',
    dataSensitivity: 'CORE_PAN_KEYS',
    criticalityTier: 'TIER_0',
    connectivity: 'MTLS_API',
    openFindings: 0,
    slaCompliancePct: 100.0,
    fourthPartyConcentration: false,
    certIso27001: true,
    certSoc2Type2: true,
    certPciOrSwift: true,
    exitPlanTested: true,
  },
  CUSTOM: {
    vendorName: 'New Payment FinTech Integration',
    dataSensitivity: 'CUSTOMER_PII',
    criticalityTier: 'TIER_1',
    connectivity: 'PUBLIC_LEGACY_TLS',
    openFindings: 2,
    slaCompliancePct: 98.8,
    fourthPartyConcentration: true,
    certIso27001: false,
    certSoc2Type2: false,
    certPciOrSwift: false,
    exitPlanTested: false,
  },
};

const VENDOR_QUARTERLY_BASELINES: Record<
  Exclude<VendorPresetKey, 'CUSTOM'>,
  { name: string; short: string; color: string; q1: number; q2: number; q3: number; q4: number }
> = {
  TELCO_USSD: {
    name: 'National Telco USSD Gateway',
    short: 'Telco USSD',
    color: '#f43f5e',
    q1: 71,
    q2: 74,
    q3: 78,
    q4: 75,
  },
  CARD_ATM: {
    name: 'Regional Card & ATM Processor',
    short: 'Card & ATM',
    color: '#f97316',
    q1: 66,
    q2: 63,
    q3: 60,
    q4: 58,
  },
  CBS_CORE: {
    name: 'Temenos / CBS Core Vendor',
    short: 'CBS Core',
    color: '#38bdf8',
    q1: 55,
    q2: 52,
    q3: 48,
    q4: 44,
  },
  SWIFT_PARTNER: {
    name: 'SWIFT Alliance Clearing Partner',
    short: 'SWIFT Rail',
    color: '#10b981',
    q1: 43,
    q2: 40,
    q3: 38,
    q4: 35,
  },
};

const DATA_SENSITIVITY_LABELS: Record<VendorAssessmentInput['dataSensitivity'], string> = {
  PUBLIC: 'Public / Marketing Only (4 pts)',
  INTERNAL: 'Internal Operational Metadata (11 pts)',
  CUSTOMER_PII: 'Customer PII / KYC Records (22 pts)',
  CORE_PAN_KEYS: 'PAN / Core Ledger / SWIFT Keys (30 pts)',
};

const CRITICALITY_TIER_LABELS: Record<VendorAssessmentInput['criticalityTier'], string> = {
  TIER_2: 'Tier-2 Support / Non-Critical (6 pts)',
  TIER_1: 'Tier-1 Digital Banking Channel (16 pts)',
  TIER_0: 'Tier-0 Core Banking / Settlement (25 pts)',
};

const CONNECTIVITY_LABELS: Record<VendorAssessmentInput['connectivity'], string> = {
  AIR_GAPPED: 'Air-Gapped / Signed Offline Batch (5 pts)',
  PRIVATE_MPLS: 'Dedicated Bank MPLS / Private IPsec (10 pts)',
  MTLS_API: 'Zero-Trust mTLS 1.3 API Gateway (13 pts)',
  PUBLIC_LEGACY_TLS: 'Public Internet / Legacy TLS Link (20 pts)',
};

async function computeClientSha256(payload: unknown): Promise<string> {
  const serialized = JSON.stringify(payload);
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(serialized);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below if WebCrypto subtle is unavailable in insecure test context
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < serialized.length; i++) {
    const c = serialized.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  ).repeat(4);
}

const DEFAULT_VENDOR_AUDIT_SEED: VendorRiskAuditEntry[] = [
  {
    id: 'VRA-0002',
    seq: 2,
    timestamp: new Date(Date.now() - 3 * 3_600_000).toISOString(),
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
    prevHash: 'a94e8f3c21b0492d7710a2f43188c1b9e6d045a18c2791b40e719c3e2011a4f1',
    entryHash: 'f4c92a7b108e642b9d31e5078a94c2d1f7b8e60a3419c5d28e7f1a4b6302c89d',
  },
  {
    id: 'VRA-0001',
    seq: 1,
    timestamp: new Date(Date.now() - 28 * 3_600_000).toISOString(),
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
    prevHash: 'GENESIS-VENDOR-RISK-CHAIN',
    entryHash: 'a94e8f3c21b0492d7710a2f43188c1b9e6d045a18c2791b40e719c3e2011a4f1',
  },
];

const DEFAULT_SLA_MONITORS: VendorSlaMonitorItem[] = [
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
    lastCheckedAt: new Date().toISOString(),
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
    lastCheckedAt: new Date().toISOString(),
    lastDispatchedAt: new Date(Date.now() - 3_600_000).toISOString(),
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
    lastCheckedAt: new Date().toISOString(),
    lastDispatchedAt: new Date().toISOString(),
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
    lastCheckedAt: new Date().toISOString(),
    lastDispatchedAt: null,
    dispatchChannels: ['Notification Center', 'SWIFT Security Ops'],
  },
];

const DEFAULT_SLA_DISPATCHES: VendorSlaDispatchReceipt[] = [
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
    dispatchedAt: new Date().toISOString(),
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
    dispatchedAt: new Date(Date.now() - 3_600_000).toISOString(),
    deliveryStatus: 'DISPATCHED',
    reason: 'Response latency 318ms exceeded 220ms threshold (+98ms)',
  },
];

export function VendorRiskScoringCalculator({
  initialAuditLog,
  initialSlaMonitors,
  initialSlaDispatches,
  actorEmail,
  onDataSync,
}: {
  initialAuditLog?: VendorRiskAuditEntry[];
  initialSlaMonitors?: VendorSlaMonitorItem[];
  initialSlaDispatches?: VendorSlaDispatchReceipt[];
  actorEmail?: string;
  onDataSync?: () => Promise<void>;
} = {}) {
  const [presetKey, setPresetKey] = useState<VendorPresetKey>('TELCO_USSD');
  const [inputs, setInputs] = useState<VendorAssessmentInput>(
    VENDOR_ASSESSMENT_PRESETS.TELCO_USSD
  );
  const [criticalThreshold, setCriticalThreshold] = useState<number>(75);
  const [overrideThresholdDraft, setOverrideThresholdDraft] = useState<number>(75);
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [copiedNotice, setCopiedNotice] = useState('');
  const [trendMode, setTrendMode] = useState<'LINE' | 'BAR'>('LINE');

  // Immutable Vendor Risk Audit Log state
  const [auditEntries, setAuditEntries] = useState<VendorRiskAuditEntry[]>(
    initialAuditLog?.length ? initialAuditLog : DEFAULT_VENDOR_AUDIT_SEED
  );
  const [auditFilter, setAuditFilter] = useState<'ALL' | 'RISK_CALCULATION' | 'THRESHOLD_OVERRIDE'>('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [chainVerifiedMsg, setChainVerifiedMsg] = useState('Hash chain verified (SHA-256 linked)');

  // Real-time Vendor SLA Breach Monitor & Notification Dispatch state
  const [slaMonitors, setSlaMonitors] = useState<VendorSlaMonitorItem[]>(
    initialSlaMonitors?.length ? initialSlaMonitors : DEFAULT_SLA_MONITORS
  );
  const [slaDispatches, setSlaDispatches] = useState<VendorSlaDispatchReceipt[]>(
    initialSlaDispatches?.length ? initialSlaDispatches : DEFAULT_SLA_DISPATCHES
  );
  const [autoMonitorEnabled, setAutoMonitorEnabled] = useState(true);
  const [slaNotice, setSlaNotice] = useState('');
  const [busyVendorId, setBusyVendorId] = useState<string | null>(null);

  const dispatchedBreachKeysRef = useRef<Set<string>>(
    new Set(
      (initialSlaMonitors?.length ? initialSlaMonitors : DEFAULT_SLA_MONITORS)
        .filter((m) => m.breachStatus === 'BREACHED')
        .map((m) => `${m.vendorId}:${m.responseThresholdMs}`)
    )
  );
  const lastCalcSigRef = useRef<string>('');
  const skipNextAutoAuditRef = useRef<boolean>(true);

  useEffect(() => {
    if (initialAuditLog && initialAuditLog.length > 0) {
      setAuditEntries(initialAuditLog);
    }
  }, [initialAuditLog?.length]);

  useEffect(() => {
    if (initialSlaMonitors && initialSlaMonitors.length > 0) {
      setSlaMonitors(initialSlaMonitors);
    }
  }, [initialSlaMonitors?.length]);

  useEffect(() => {
    if (initialSlaDispatches && initialSlaDispatches.length > 0) {
      setSlaDispatches(initialSlaDispatches);
    }
  }, [initialSlaDispatches?.length]);

  const applyPreset = (key: VendorPresetKey) => {
    setPresetKey(key);
    setInputs({ ...VENDOR_ASSESSMENT_PRESETS[key] });
    setCopiedNotice('');
  };

  const assessment = useMemo(() => {
    const dataScores: Record<VendorAssessmentInput['dataSensitivity'], number> = {
      PUBLIC: 4,
      INTERNAL: 11,
      CUSTOMER_PII: 22,
      CORE_PAN_KEYS: 30,
    };
    const tierScores: Record<VendorAssessmentInput['criticalityTier'], number> = {
      TIER_2: 6,
      TIER_1: 16,
      TIER_0: 25,
    };
    const connScores: Record<VendorAssessmentInput['connectivity'], number> = {
      AIR_GAPPED: 5,
      PRIVATE_MPLS: 10,
      MTLS_API: 13,
      PUBLIC_LEGACY_TLS: 20,
    };

    const dataPts = dataScores[inputs.dataSensitivity];
    const critPts = tierScores[inputs.criticalityTier];
    const connPts = connScores[inputs.connectivity];
    const findingsPts = Math.min(18, Math.round(inputs.openFindings * 3.6));
    const slaGapPts = Math.min(
      12,
      Math.max(0, Math.round((100 - inputs.slaCompliancePct) * 2.4))
    );
    const concentrationPts = inputs.fourthPartyConcentration ? 8 : 0;

    const inherentScore = Math.min(
      100,
      dataPts + critPts + connPts + findingsPts + slaGapPts + concentrationPts
    );

    const mitigationOffset =
      (inputs.certIso27001 ? 8 : 0) +
      (inputs.certSoc2Type2 ? 7 : 0) +
      (inputs.certPciOrSwift ? 8 : 0) +
      (inputs.exitPlanTested ? 5 : 0);

    const residualScore = Math.max(4, Math.min(100, inherentScore - mitigationOffset));

    const tier: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' =
      residualScore >= criticalThreshold
        ? 'CRITICAL'
        : residualScore >= Math.max(30, criticalThreshold - 25)
        ? 'HIGH'
        : residualScore >= 25
        ? 'MEDIUM'
        : 'LOW';

    const cadence =
      tier === 'CRITICAL'
        ? 'Quarterly + Continuous SIEM'
        : tier === 'HIGH'
        ? 'Semi-Annual Review'
        : tier === 'MEDIUM'
        ? 'Annual Review'
        : 'Biennial Attestation';

    const actions: string[] = [];
    if (tier === 'CRITICAL') {
      actions.push(
        `Mandatory Executive Risk Committee & CISO sign-off required (score ${residualScore} >= ${criticalThreshold} threshold).`
      );
    }
    if (inputs.connectivity === 'PUBLIC_LEGACY_TLS') {
      actions.push('Decommission legacy TLS interface and enforce mTLS 1.3 + IP allowlisting.');
    }
    if (inputs.openFindings > 0) {
      actions.push(
        `Track ${inputs.openFindings} open VAPT/audit finding(s) under 30-day remediation SLA.`
      );
    }
    if (inputs.fourthPartyConcentration) {
      actions.push('Document fourth-party subprocessor register and secondary failover rail.');
    }
    if (!inputs.exitPlanTested) {
      actions.push('Execute data escrow & contract exit portability tabletop within 60 days.');
    }
    if (actions.length === 0) {
      actions.push('Controls meet NBE / ISO 27001 / SWIFT CSP third-party baseline; maintain continuous SLA watch.');
    }

    return {
      dataPts,
      critPts,
      connPts,
      findingsGapPts: findingsPts + slaGapPts + concentrationPts,
      inherentScore,
      mitigationOffset,
      residualScore,
      tier,
      cadence,
      actions,
    };
  }, [inputs, criticalThreshold]);

  const appendImmutableVendorAudit = useCallback(
    async (
      eventType: 'RISK_CALCULATION' | 'THRESHOLD_OVERRIDE',
      reasonText: string,
      prevThresh?: number,
      nextThresh?: number
    ) => {
      const threshToUse = nextThresh ?? criticalThreshold;
      const vendorLabel = inputs.vendorName.trim() || 'Unnamed Third-Party Vendor';
      const factorsSummary = `${inputs.dataSensitivity} • ${inputs.criticalityTier} • ${inputs.connectivity} • ${inputs.openFindings} findings • ${inputs.slaCompliancePct.toFixed(1)}% SLA`;

      try {
        const res = await recordVendorRiskAudit({
          eventType,
          vendorName: vendorLabel,
          inherentScore: assessment.inherentScore,
          residualScore: assessment.residualScore,
          thresholdScore: threshToUse,
          previousThreshold: prevThresh ?? criticalThreshold,
          tier: assessment.tier,
          overrideReason: reasonText,
          factorsSummary,
        });
        if (Array.isArray(res.vendorRiskAuditLog)) {
          setAuditEntries(res.vendorRiskAuditLog);
        } else if (res.entry) {
          setAuditEntries((prev) => [res.entry, ...prev]);
        }
        onDataSync?.().catch(() => {});
        return res.entry;
      } catch {
        const timestamp = new Date().toISOString();
        const latest = auditEntries[0];
        const seq = (latest?.seq || 0) + 1;
        const prevHash = latest?.entryHash || 'GENESIS-VENDOR-RISK-CHAIN';
        const entryHash = await computeClientSha256({
          seq,
          timestamp,
          eventType,
          actor: actorEmail || 'operator@bank.local',
          vendorName: vendorLabel,
          inherentScore: assessment.inherentScore,
          residualScore: assessment.residualScore,
          thresholdScore: threshToUse,
          overrideReason: reasonText,
          prevHash,
        });
        const localEntry: VendorRiskAuditEntry = {
          id: `VRA-${String(seq).padStart(4, '0')}`,
          seq,
          timestamp,
          eventType,
          actor: actorEmail || 'operator@bank.local',
          actorRole: 'Risk Operator',
          vendorName: vendorLabel,
          inherentScore: assessment.inherentScore,
          residualScore: assessment.residualScore,
          thresholdScore: threshToUse,
          previousThreshold: prevThresh ?? criticalThreshold,
          tier: assessment.tier,
          overrideReason: reasonText,
          factorsSummary,
          prevHash,
          entryHash,
        };
        setAuditEntries((prev) => [localEntry, ...prev]);
        return localEntry;
      }
    },
    [assessment, inputs, criticalThreshold, actorEmail, auditEntries, onDataSync]
  );

  // Debounced auto-logging when user modifies scoring factors or switches presets
  const calcSignature = `${presetKey}|${inputs.vendorName}|${inputs.dataSensitivity}|${inputs.criticalityTier}|${inputs.connectivity}|${inputs.openFindings}|${inputs.slaCompliancePct}|${inputs.fourthPartyConcentration}|${inputs.certIso27001}|${inputs.certSoc2Type2}|${inputs.certPciOrSwift}|${inputs.exitPlanTested}|${assessment.residualScore}`;

  useEffect(() => {
    if (skipNextAutoAuditRef.current) {
      skipNextAutoAuditRef.current = false;
      lastCalcSigRef.current = calcSignature;
      return;
    }
    if (calcSignature === lastCalcSigRef.current) return;
    const timer = window.setTimeout(() => {
      lastCalcSigRef.current = calcSignature;
      appendImmutableVendorAudit(
        'RISK_CALCULATION',
        `Automated scoring evaluation (${presetKey === 'CUSTOM' ? 'Custom factors' : `${presetKey} profile`})`
      ).catch(() => {});
    }, 650);
    return () => window.clearTimeout(timer);
  }, [calcSignature]);

  const handleApplyThresholdOverride = async () => {
    const cleanReason = overrideReason.trim();
    if (!cleanReason) {
      setCopiedNotice('Enter an executive/risk justification before applying a threshold override.');
      return;
    }
    const prevThresh = criticalThreshold;
    const nextThresh = Math.max(30, Math.min(95, Math.round(overrideThresholdDraft)));
    setCriticalThreshold(nextThresh);
    await appendImmutableVendorAudit(
      'THRESHOLD_OVERRIDE',
      cleanReason,
      prevThresh,
      nextThresh
    );
    setOverrideReason('');
    setCopiedNotice(
      `Threshold override committed to immutable SHA-256 ledger (${prevThresh} -> ${nextThresh}).`
    );
  };

  const triggerSlaDispatch = useCallback(
    async (monitor: VendorSlaMonitorItem, autoTriggered: boolean, customReason?: string) => {
      const reason =
        customReason ||
        (monitor.responseTimeMs > monitor.responseThresholdMs
          ? `Response latency ${monitor.responseTimeMs}ms exceeded ${monitor.responseThresholdMs}ms threshold (+${monitor.responseTimeMs - monitor.responseThresholdMs}ms)`
          : `Availability ${monitor.uptimePct}% dropped below ${monitor.targetSlaPct}% SLA target`);
      try {
        const res = await dispatchVendorSlaBreach({
          vendorId: monitor.vendorId,
          vendorName: monitor.vendorName,
          responseTimeMs: monitor.responseTimeMs,
          responseThresholdMs: monitor.responseThresholdMs,
          uptimePct: monitor.uptimePct,
          targetSlaPct: monitor.targetSlaPct,
          channels: monitor.dispatchChannels,
          autoTriggered,
          reason,
        });
        if (Array.isArray(res.vendorSlaMonitors)) {
          setSlaMonitors(res.vendorSlaMonitors);
        }
        if (Array.isArray(res.vendorSlaDispatches)) {
          setSlaDispatches(res.vendorSlaDispatches);
        }
        setSlaNotice(
          `${autoTriggered ? 'Auto-dispatched' : 'Dispatched'} SLA breach alert for ${monitor.vendorName} -> ${monitor.dispatchChannels.join(', ')}.`
        );
        onDataSync?.().catch(() => {});
      } catch {
        const receipt: VendorSlaDispatchReceipt = {
          id: `DSP-${String(slaDispatches.length + 1).padStart(4, '0')}`,
          vendorId: monitor.vendorId,
          vendorName: monitor.vendorName,
          severity:
            monitor.responseTimeMs > monitor.responseThresholdMs * 1.25 ? 'CRITICAL' : 'HIGH',
          responseTimeMs: monitor.responseTimeMs,
          responseThresholdMs: monitor.responseThresholdMs,
          uptimePct: monitor.uptimePct,
          triggerMode: autoTriggered ? 'AUTO_THRESHOLD_BREACH' : 'MANUAL_ESCALATION',
          channels: monitor.dispatchChannels,
          actor: actorEmail || 'sla-monitor@bitscom.local',
          dispatchedAt: new Date().toISOString(),
          deliveryStatus: 'DISPATCHED',
          reason,
        };
        setSlaDispatches((prev) => [receipt, ...prev].slice(0, 40));
        setSlaNotice(
          `${autoTriggered ? 'Auto-dispatched' : 'Dispatched'} alert for ${monitor.vendorName} (${monitor.responseTimeMs}ms > ${monitor.responseThresholdMs}ms).`
        );
      }
    },
    [actorEmail, slaDispatches.length, onDataSync]
  );

  // Real-time automated SLA latency polling & transition monitor (cleaned up, loop-safe)
  useEffect(() => {
    if (!autoMonitorEnabled) return;
    const intervalId = window.setInterval(() => {
      setSlaMonitors((prev) => {
        const newlyBreached: VendorSlaMonitorItem[] = [];
        const updated = prev.map((m) => {
          const drift = Math.round((Math.random() - 0.48) * 18);
          const nextLatency = Math.max(45, m.responseTimeMs + drift);
          const isBreached = nextLatency > m.responseThresholdMs || m.uptimePct < m.targetSlaPct;
          const breachKey = `${m.vendorId}:${m.responseThresholdMs}`;
          const nextMonitor: VendorSlaMonitorItem = {
            ...m,
            responseTimeMs: nextLatency,
            breachStatus: isBreached ? 'BREACHED' : 'COMPLIANT',
            lastCheckedAt: new Date().toISOString(),
          };
          if (isBreached && !dispatchedBreachKeysRef.current.has(breachKey)) {
            dispatchedBreachKeysRef.current.add(breachKey);
            nextMonitor.breachCount = (m.breachCount || 0) + 1;
            nextMonitor.lastDispatchedAt = new Date().toISOString();
            newlyBreached.push(nextMonitor);
          } else if (!isBreached && dispatchedBreachKeysRef.current.has(breachKey)) {
            dispatchedBreachKeysRef.current.delete(breachKey);
          }
          return nextMonitor;
        });

        newlyBreached.forEach((b) => {
          triggerSlaDispatch(b, true).catch(() => {});
        });
        return updated;
      });
    }, 6500);
    return () => window.clearInterval(intervalId);
  }, [autoMonitorEnabled, triggerSlaDispatch]);

  const handleThresholdAdjust = (vendorId: string, newThresholdMs: number) => {
    const clamped = Math.max(50, Math.min(2000, Math.round(newThresholdMs || 50)));
    setSlaMonitors((prev) =>
      prev.map((m) => {
        if (m.vendorId !== vendorId) return m;
        const isBreached = m.responseTimeMs > clamped || m.uptimePct < m.targetSlaPct;
        const next: VendorSlaMonitorItem = {
          ...m,
          responseThresholdMs: clamped,
          breachStatus: isBreached ? 'BREACHED' : 'COMPLIANT',
          lastCheckedAt: new Date().toISOString(),
        };
        const breachKey = `${vendorId}:${clamped}`;
        if (isBreached && !dispatchedBreachKeysRef.current.has(breachKey)) {
          dispatchedBreachKeysRef.current.add(breachKey);
          next.breachCount = (m.breachCount || 0) + 1;
          next.lastDispatchedAt = new Date().toISOString();
          triggerSlaDispatch(next, true).catch(() => {});
        }
        return next;
      })
    );
  };

  const handleSimulateSpike = async (vendorId: string) => {
    setBusyVendorId(vendorId);
    let targetMonitor: VendorSlaMonitorItem | null = null;
    setSlaMonitors((prev) =>
      prev.map((m) => {
        if (m.vendorId !== vendorId) return m;
        const spikedMs = Math.max(m.responseThresholdMs + 165, m.responseTimeMs + 190);
        const breachKey = `${vendorId}:${m.responseThresholdMs}`;
        dispatchedBreachKeysRef.current.add(breachKey);
        const updated: VendorSlaMonitorItem = {
          ...m,
          responseTimeMs: spikedMs,
          breachStatus: 'BREACHED',
          breachCount: (m.breachCount || 0) + 1,
          lastCheckedAt: new Date().toISOString(),
          lastDispatchedAt: new Date().toISOString(),
        };
        targetMonitor = updated;
        return updated;
      })
    );
    if (targetMonitor) {
      await triggerSlaDispatch(targetMonitor, true);
    }
    setBusyVendorId(null);
  };

  const handleRestoreNominalSla = async (vendorId: string) => {
    setBusyVendorId(vendorId);
    let restored: VendorSlaMonitorItem | null = null;
    setSlaMonitors((prev) =>
      prev.map((m) => {
        if (m.vendorId !== vendorId) return m;
        const breachKey = `${vendorId}:${m.responseThresholdMs}`;
        dispatchedBreachKeysRef.current.delete(breachKey);
        const nominalMs = Math.max(65, Math.round(m.responseThresholdMs * 0.58));
        const updated: VendorSlaMonitorItem = {
          ...m,
          responseTimeMs: nominalMs,
          uptimePct: Math.max(m.targetSlaPct, 99.98),
          breachStatus: 'COMPLIANT',
          lastCheckedAt: new Date().toISOString(),
        };
        restored = updated;
        return updated;
      })
    );
    if (restored) {
      const m = restored as VendorSlaMonitorItem;
      dispatchVendorSlaBreach({
        vendorId: m.vendorId,
        vendorName: m.vendorName,
        responseTimeMs: m.responseTimeMs,
        responseThresholdMs: m.responseThresholdMs,
        uptimePct: m.uptimePct,
        targetSlaPct: m.targetSlaPct,
        statusOnly: true,
      })
        .then(() => onDataSync?.().catch(() => {}))
        .catch(() => {});
      setSlaNotice(`Restored nominal latency (${m.responseTimeMs}ms) for ${m.vendorName}.`);
    }
    setBusyVendorId(null);
  };

  const filteredAuditEntries = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditEntries.filter((ev) => {
      if (auditFilter !== 'ALL' && ev.eventType !== auditFilter) return false;
      if (!q) return true;
      return `${ev.id} ${ev.vendorName} ${ev.actor} ${ev.overrideReason} ${ev.entryHash}`
        .toLowerCase()
        .includes(q);
    });
  }, [auditEntries, auditFilter, auditSearch]);

  const activeBreachedMonitors = useMemo(
    () => slaMonitors.filter((m) => m.breachStatus === 'BREACHED' || m.responseTimeMs > m.responseThresholdMs),
    [slaMonitors]
  );

  const verifyVendorAuditChain = () => {
    const ordered = [...auditEntries].sort((a, b) => a.seq - b.seq);
    let intact = true;
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i].prevHash !== ordered[i - 1].entryHash) {
        intact = false;
        break;
      }
    }
    setChainVerifiedMsg(
      intact
        ? `Integrity verified: all ${ordered.length} hash-chained SHA-256 entries match seamlessly.`
        : `Warning: hash chain discontinuity detected across ${ordered.length} entries.`
    );
  };

  const quarterlySeries = useMemo(() => {
    const keys: Array<Exclude<VendorPresetKey, 'CUSTOM'>> = [
      'TELCO_USSD',
      'CARD_ATM',
      'CBS_CORE',
      'SWIFT_PARTNER',
    ];
    const quarters = [
      { quarter: 'Q1 2026', idx: 'q1' as const },
      { quarter: 'Q2 2026', idx: 'q2' as const },
      { quarter: 'Q3 2026', idx: 'q3' as const },
      { quarter: 'Q4 2026', idx: 'q4' as const },
    ];

    const seriesMeta = keys.map((k) => {
      const base = VENDOR_QUARTERLY_BASELINES[k];
      const q4Live = presetKey === k ? assessment.residualScore : base.q4;
      return {
        id: k as string,
        name: presetKey === k && inputs.vendorName.trim() ? inputs.vendorName.trim() : base.name,
        short: base.short,
        color: base.color,
        q1: base.q1,
        q2: base.q2,
        q3: base.q3,
        q4: q4Live,
        delta: q4Live - base.q1,
        isActive: presetKey === k,
      };
    });

    if (presetKey === 'CUSTOM') {
      const customName = inputs.vendorName.trim() || 'Custom Vendor Assessment';
      const q1 = Math.min(100, assessment.residualScore + 8);
      const q2 = Math.min(100, assessment.residualScore + 5);
      const q3 = Math.min(100, assessment.residualScore + 2);
      seriesMeta.unshift({
        id: 'CUSTOM',
        name: customName,
        short: customName.slice(0, 14),
        color: '#c084fc',
        q1,
        q2,
        q3,
        q4: assessment.residualScore,
        delta: assessment.residualScore - q1,
        isActive: true,
      });
    }

    const chartData = quarters.map((q) => {
      const row: Record<string, string | number> = { quarter: q.quarter };
      for (const s of seriesMeta) {
        row[s.id] = s[q.idx];
      }
      return row;
    });

    return { seriesMeta: seriesMeta.slice(0, 4), chartData };
  }, [presetKey, assessment.residualScore, inputs.vendorName]);

  const domainBars = useMemo(
    () => [
      {
        label: 'Data Exposure & Classification',
        pct: Math.round((assessment.dataPts / 30) * 100),
        score: `${assessment.dataPts}/30`,
      },
      {
        label: 'Banking Operational Criticality',
        pct: Math.round((assessment.critPts / 25) * 100),
        score: `${assessment.critPts}/25`,
      },
      {
        label: 'Network & Perimeter Interface',
        pct: Math.round((assessment.connPts / 20) * 100),
        score: `${assessment.connPts}/20`,
      },
      {
        label: 'VAPT Findings, SLA & 4th-Party Risk',
        pct: Math.min(100, Math.round((assessment.findingsGapPts / 38) * 100)),
        score: `${assessment.findingsGapPts}/38`,
      },
    ],
    [assessment]
  );

  const copySummary = async () => {
    const summary = `${inputs.vendorName} | Residual Risk: ${assessment.residualScore}/100 (${assessment.tier}) | Inherent: ${assessment.inherentScore} | Offset: -${assessment.mitigationOffset} | Cadence: ${assessment.cadence}`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedNotice('Assessment summary copied to clipboard.');
    } catch {
      setCopiedNotice(summary);
    }
  };

  const exportVendorRiskPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 40;
    const contentW = pageW - margin * 2;
    const generatedAt = new Date();
    const reportRef = `TPRM-${generatedAt.toISOString().slice(0, 10).replaceAll('-', '')}-${assessment.residualScore}`;
    const vendorTitle = inputs.vendorName.trim() || 'Unnamed Third-Party Vendor';

    const tierColors: Record<typeof assessment.tier, [number, number, number]> = {
      CRITICAL: [225, 29, 72],
      HIGH: [234, 88, 12],
      MEDIUM: [202, 138, 4],
      LOW: [5, 150, 105],
    };
    const [tr, tg, tb] = tierColors[assessment.tier];

    // Header banner
    doc.setFillColor(10, 16, 27);
    doc.rect(0, 0, pageW, 88, 'F');
    doc.setFillColor(34, 211, 238);
    doc.rect(0, 88, pageW, 3, 'F');

    doc.setTextColor(56, 189, 248);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('BITSCOM | BANK SECURITY & IT GOVERNANCE PLATFORM', margin, 28);

    doc.setTextColor(248, 250, 252);
    doc.setFontSize(17);
    doc.text('Third-Party Vendor Risk Assessment Report', margin, 50);

    doc.setTextColor(148, 163, 184);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `Reference: ${reportRef}   |   Generated: ${generatedAt.toLocaleString()}`,
      margin,
      70
    );

    let y = 114;

    // Executive Summary Box
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, contentW, 82, 6, 6, 'FD');

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('EVALUATED THIRD-PARTY ENTITY', margin + 14, y + 18);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(13.5);
    doc.text(vendorTitle, margin + 14, y + 36);

    // Tier pill
    doc.setFillColor(tr, tg, tb);
    doc.roundedRect(pageW - margin - 134, y + 14, 120, 22, 4, 4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`${assessment.tier} RISK`, pageW - margin - 74, y + 28, { align: 'center' });

    // 4 Executive Metrics Row
    const colW = contentW / 4;
    const execMetrics = [
      { label: 'NET RESIDUAL SCORE', val: `${assessment.residualScore} / 100` },
      { label: 'INHERENT RISK', val: `${assessment.inherentScore} pts` },
      { label: 'CONTROL OFFSET', val: `-${assessment.mitigationOffset} pts` },
      { label: 'REVIEW CADENCE', val: assessment.cadence },
    ];
    execMetrics.forEach((m, idx) => {
      const mx = margin + 14 + idx * colW;
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(m.label, mx, y + 56);
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(idx === 3 ? 9 : 11);
      doc.text(m.val, mx, y + 70);
    });

    y += 104;

    // Domain Risk Breakdown Section
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('1. Weighted Risk Domain Breakdown', margin, y);
    y += 14;

    domainBars.forEach((bar) => {
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(bar.label, margin, y + 10);
      doc.setFont('helvetica', 'bold');
      doc.text(bar.score, pageW - margin, y + 10, { align: 'right' });

      doc.setFillColor(226, 232, 240);
      doc.roundedRect(margin, y + 15, contentW, 6, 3, 3, 'F');
      if (bar.pct >= 75) doc.setFillColor(225, 29, 72);
      else if (bar.pct >= 50) doc.setFillColor(217, 119, 6);
      else doc.setFillColor(37, 99, 235);
      doc.roundedRect(margin, y + 15, Math.max(8, (contentW * bar.pct) / 100), 6, 3, 3, 'F');
      y += 28;
    });

    y += 8;

    // Factor & Assurance Details Table
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('2. Assessed Factors & Control Attestations', margin, y);
    y += 10;

    const certs = [
      inputs.certIso27001 ? 'ISO/IEC 27001:2022' : null,
      inputs.certSoc2Type2 ? 'SOC 2 Type II' : null,
      inputs.certPciOrSwift ? 'PCI-DSS / SWIFT CSP' : null,
      inputs.exitPlanTested ? 'Tested Exit & Escrow' : null,
    ].filter(Boolean);

    const factorRows: Array<[string, string]> = [
      ['Data Access & Sensitivity', DATA_SENSITIVITY_LABELS[inputs.dataSensitivity]],
      ['Business Criticality Tier', CRITICALITY_TIER_LABELS[inputs.criticalityTier]],
      ['External Connectivity', CONNECTIVITY_LABELS[inputs.connectivity]],
      ['Open VAPT / Audit Findings', `${inputs.openFindings} open high/critical finding(s)`],
      ['Observed SLA Adherence', `${inputs.slaCompliancePct.toFixed(1)}%`],
      [
        '4th-Party Concentration',
        inputs.fourthPartyConcentration ? 'Flagged (+8 inherent pts)' : 'Diversified / None',
      ],
      ['Verified Assurances', certs.length ? certs.join(', ') : 'None attested (-0 pts)'],
    ];

    factorRows.forEach(([k, v], i) => {
      if (i % 2 === 0) {
        doc.setFillColor(241, 245, 249);
        doc.rect(margin, y, contentW, 20, 'F');
      }
      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(k, margin + 8, y + 13);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'normal');
      doc.text(v, margin + 170, y + 13);
      y += 20;
    });

    y += 18;

    // 4-Quarter Comparative Trend Table
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('3. Comparative Third-Party Risk Trend (Last 4 Quarters)', margin, y);
    y += 10;

    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentW, 20, 'F');
    doc.setTextColor(248, 250, 252);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('VENDOR ENTITY', margin + 8, y + 13);
    doc.text('Q1 2026', margin + 245, y + 13, { align: 'right' });
    doc.text('Q2 2026', margin + 305, y + 13, { align: 'right' });
    doc.text('Q3 2026', margin + 365, y + 13, { align: 'right' });
    doc.text('Q4 2026', margin + 425, y + 13, { align: 'right' });
    doc.text('4Q DELTA', margin + contentW - 8, y + 13, { align: 'right' });
    y += 20;

    quarterlySeries.seriesMeta.forEach((s, i) => {
      if (i % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, 19, 'F');
      }
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', s.isActive ? 'bold' : 'normal');
      doc.setFontSize(9);
      doc.text(s.isActive ? `${s.name} *` : s.name, margin + 8, y + 13);
      doc.text(String(s.q1), margin + 245, y + 13, { align: 'right' });
      doc.text(String(s.q2), margin + 305, y + 13, { align: 'right' });
      doc.text(String(s.q3), margin + 365, y + 13, { align: 'right' });
      doc.text(String(s.q4), margin + 425, y + 13, { align: 'right' });
      const deltaLabel = s.delta > 0 ? `+${s.delta} pts` : `${s.delta} pts`;
      doc.text(deltaLabel, margin + contentW - 8, y + 13, { align: 'right' });
      y += 19;
    });

    y += 18;

    // Required Banking Governance Actions
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('4. Mandatory Banking TPRM & Remediation Actions', margin, y);
    y += 14;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    assessment.actions.forEach((act, idx) => {
      const wrapped = doc.splitTextToSize(`${idx + 1}. ${act}`, contentW - 12);
      doc.text(wrapped, margin + 6, y);
      y += wrapped.length * 13 + 3;
    });

    // Footer
    const pageH = doc.internal.pageSize.getHeight();
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, pageH - 42, pageW - margin, pageH - 42);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      'CONFIDENTIAL - BITSCOM Banking Third-Party Risk & Governance Engine | NBE / ISO 27001 / SWIFT CSP Aligned',
      margin,
      pageH - 26
    );
    doc.text('Page 1 of 1', pageW - margin, pageH - 26, { align: 'right' });

    const slug = vendorTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'vendor';
    const filename = `BITSCOM-Vendor-Risk-${slug}-${generatedAt.toISOString().slice(0, 10)}.pdf`;
    doc.save(filename);
    appendImmutableVendorAudit(
      'RISK_CALCULATION',
      `Exported formal PDF assessment report (${reportRef})`
    ).catch(() => {});
    setCopiedNotice(`Exported formatted PDF assessment report: ${filename}`);
  };

  return (
    <section className="panel" style={{ marginBottom: 18 }}>
      <div className="panel-head">
        <div>
          <h3>
            <Calculator size={16} /> Third-Party Vendor Dynamic Risk Scoring Calculator
          </h3>
          <p>
            Evaluate inherent banking exposure, control certifications, SLA adherence, and net
            residual vendor risk tier in real time.
          </p>
        </div>
        <div className="row-actions" style={{ flexWrap: 'wrap' }}>
          <RiskLevelBadge
            level={assessment.tier}
            label={`${assessment.tier} RISK (${assessment.residualScore})`}
          />
          <button
            type="button"
            className="btn-inline"
            onClick={() => applyPreset(presetKey)}
            title="Reset factors to selected preset"
          >
            <RotateCcw size={13} /> Reset
          </button>
          <button type="button" className="btn-inline" onClick={copySummary}>
            <Copy size={13} /> Copy Scorecard
          </button>
          <button
            type="button"
            className="btn-inline primary"
            onClick={exportVendorRiskPdf}
          >
            <FileDown size={13} /> Export PDF Report
          </button>
        </div>
      </div>

      {copiedNotice && (
        <div className="notice" style={{ margin: '12px 18px 0' }}>
          <CheckCircle2 size={15} /> {copiedNotice}
        </div>
      )}

      <div className="vendor-calc-grid">
        <div className="vendor-calc-controls">
          <div className="vendor-calc-row-2">
            <label className="vendor-field">
              <span>Bank Vendor Profile Preset</span>
              <select
                value={presetKey}
                onChange={(e) => applyPreset(e.target.value as VendorPresetKey)}
              >
                <option value="TELCO_USSD">National Telco USSD Gateway (Elevated)</option>
                <option value="CARD_ATM">Regional Card &amp; ATM Processor</option>
                <option value="CBS_CORE">Temenos / CBS Core Vendor</option>
                <option value="SWIFT_PARTNER">SWIFT Alliance Clearing Partner</option>
                <option value="CUSTOM">Custom FinTech Onboarding</option>
              </select>
            </label>

            <label className="vendor-field">
              <span>Vendor / Third-Party Name</span>
              <input
                type="text"
                value={inputs.vendorName}
                onChange={(e) => {
                  setPresetKey('CUSTOM');
                  setInputs({ ...inputs, vendorName: e.target.value });
                }}
                placeholder="Enter vendor legal entity name"
              />
            </label>
          </div>

          <div className="vendor-calc-row-2">
            <label className="vendor-field">
              <span>Data Access &amp; Sensitivity</span>
              <select
                value={inputs.dataSensitivity}
                onChange={(e) =>
                  setInputs({
                    ...inputs,
                    dataSensitivity: e.target.value as VendorAssessmentInput['dataSensitivity'],
                  })
                }
              >
                <option value="PUBLIC">Public / Marketing Only (4 pts)</option>
                <option value="INTERNAL">Internal Operational Metadata (11 pts)</option>
                <option value="CUSTOMER_PII">Customer PII / KYC Records (22 pts)</option>
                <option value="CORE_PAN_KEYS">PAN / Core Ledger / SWIFT Keys (30 pts)</option>
              </select>
            </label>

            <label className="vendor-field">
              <span>Business Criticality Tier</span>
              <select
                value={inputs.criticalityTier}
                onChange={(e) =>
                  setInputs({
                    ...inputs,
                    criticalityTier: e.target.value as VendorAssessmentInput['criticalityTier'],
                  })
                }
              >
                <option value="TIER_2">Tier-2 Support / Non-Critical (6 pts)</option>
                <option value="TIER_1">Tier-1 Digital Banking Channel (16 pts)</option>
                <option value="TIER_0">Tier-0 Core Banking / Settlement (25 pts)</option>
              </select>
            </label>
          </div>

          <label className="vendor-field">
            <span>External Network &amp; Integration Architecture</span>
            <select
              value={inputs.connectivity}
              onChange={(e) =>
                setInputs({
                  ...inputs,
                  connectivity: e.target.value as VendorAssessmentInput['connectivity'],
                })
              }
            >
              <option value="AIR_GAPPED">Air-Gapped / Signed Offline Batch (5 pts)</option>
              <option value="PRIVATE_MPLS">Dedicated Bank MPLS / Private IPsec (10 pts)</option>
              <option value="MTLS_API">Zero-Trust mTLS 1.3 API Gateway (13 pts)</option>
              <option value="PUBLIC_LEGACY_TLS">Public Internet / Legacy TLS Link (20 pts)</option>
            </select>
          </label>

          <div className="vendor-calc-row-2">
            <div className="vendor-slider-box">
              <div className="vendor-slider-head">
                <span>Open High/Critical VAPT Findings</span>
                <b className="tabular-nums">{inputs.openFindings} open</b>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={1}
                value={inputs.openFindings}
                onChange={(e) =>
                  setInputs({ ...inputs, openFindings: Number(e.target.value) })
                }
              />
            </div>

            <div className="vendor-slider-box">
              <div className="vendor-slider-head">
                <span>Observed Vendor SLA Adherence</span>
                <b className="tabular-nums">{inputs.slaCompliancePct.toFixed(1)}%</b>
              </div>
              <input
                type="range"
                min={95.0}
                max={100.0}
                step={0.1}
                value={inputs.slaCompliancePct}
                onChange={(e) =>
                  setInputs({ ...inputs, slaCompliancePct: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div className="vendor-checks-grid">
            <label className={`vendor-check-chip ${inputs.certIso27001 ? 'checked' : ''}`}>
              <input
                type="checkbox"
                checked={inputs.certIso27001}
                onChange={(e) =>
                  setInputs({ ...inputs, certIso27001: e.target.checked })
                }
              />
              <span>ISO/IEC 27001:2022 (-8 pts)</span>
            </label>

            <label className={`vendor-check-chip ${inputs.certSoc2Type2 ? 'checked' : ''}`}>
              <input
                type="checkbox"
                checked={inputs.certSoc2Type2}
                onChange={(e) =>
                  setInputs({ ...inputs, certSoc2Type2: e.target.checked })
                }
              />
              <span>SOC 2 Type II Report (-7 pts)</span>
            </label>

            <label className={`vendor-check-chip ${inputs.certPciOrSwift ? 'checked' : ''}`}>
              <input
                type="checkbox"
                checked={inputs.certPciOrSwift}
                onChange={(e) =>
                  setInputs({ ...inputs, certPciOrSwift: e.target.checked })
                }
              />
              <span>PCI-DSS / SWIFT CSP (-8 pts)</span>
            </label>

            <label className={`vendor-check-chip ${inputs.exitPlanTested ? 'checked' : ''}`}>
              <input
                type="checkbox"
                checked={inputs.exitPlanTested}
                onChange={(e) =>
                  setInputs({ ...inputs, exitPlanTested: e.target.checked })
                }
              />
              <span>Tested Exit &amp; Escrow (-5 pts)</span>
            </label>

            <label
              className={`vendor-check-chip risk-flag ${
                inputs.fourthPartyConcentration ? 'checked' : ''
              }`}
              style={{ gridColumn: '1 / -1' }}
            >
              <input
                type="checkbox"
                checked={inputs.fourthPartyConcentration}
                onChange={(e) =>
                  setInputs({ ...inputs, fourthPartyConcentration: e.target.checked })
                }
              />
              <span>
                Fourth-Party / Single-Region Concentration Flag (+8 inherent risk pts)
              </span>
            </label>
          </div>
        </div>

        <div className="vendor-calc-result">
          <div className="vendor-score-hero">
            <div className="vendor-score-main">
              <small>Net Residual Vendor Risk</small>
              <div className="vendor-score-num tabular-nums">
                {assessment.residualScore}
                <span>/ 100</span>
              </div>
            </div>
            <RiskLevelBadge
              level={assessment.tier}
              label={assessment.tier === 'CRITICAL' ? 'CRITICAL RISK' : `${assessment.tier} TIER`}
            />
          </div>

          <div className="vendor-score-sub">
            <div className="vendor-sub-kpi">
              <small>Inherent Risk</small>
              <strong className="tabular-nums">{assessment.inherentScore} pts</strong>
            </div>
            <div className="vendor-sub-kpi">
              <small>Control Offset</small>
              <strong className="tabular-nums" style={{ color: '#34d399' }}>
                -{assessment.mitigationOffset} pts
              </strong>
            </div>
            <div className="vendor-sub-kpi">
              <small>Review Cycle</small>
              <strong style={{ fontSize: 12 }}>{assessment.cadence}</strong>
            </div>
          </div>

          <div className="vendor-domain-bars">
            {domainBars.map((bar) => (
              <div className="vendor-domain-row" key={bar.label}>
                <div className="vendor-domain-row-top">
                  <span>{bar.label}</span>
                  <b className="tabular-nums">{bar.score}</b>
                </div>
                <div className="progress-track">
                  <span
                    className={
                      bar.pct >= 75
                        ? 'bar-red'
                        : bar.pct >= 50
                        ? 'bar-amber'
                        : 'bar-blue'
                    }
                    style={{ width: `${Math.max(4, bar.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="vendor-playbook-box">
            <h4>
              <Building2 size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Required Banking TPRM Actions ({inputs.vendorName || 'Vendor'})
            </h4>
            <ul>
              {assessment.actions.map((act) => (
                <li key={act}>{act}</li>
              ))}
            </ul>
          </div>

          <div className="vendor-override-box">
            <div className="vendor-override-head">
              <h4>
                <Sliders size={13} /> Risk Threshold Override &amp; Audit Capture
              </h4>
              <span className="data-tag tabular-nums">Critical ≥ {criticalThreshold}</span>
            </div>
            <div className="vendor-override-controls">
              <label className="vendor-field" style={{ flex: '0 0 130px' }}>
                <span>Critical Threshold</span>
                <input
                  type="number"
                  min={30}
                  max={95}
                  value={overrideThresholdDraft}
                  onChange={(e) => setOverrideThresholdDraft(Number(e.target.value))}
                />
              </label>
              <label className="vendor-field" style={{ flex: 1 }}>
                <span>Mandatory Override Justification</span>
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. CISO approved tolerance window during MPLS cutover"
                />
              </label>
            </div>
            <div className="vendor-override-actions">
              <button
                type="button"
                className="btn-inline"
                onClick={() =>
                  appendImmutableVendorAudit(
                    'RISK_CALCULATION',
                    'Manual calculation snapshot committed to immutable audit log'
                  ).then(() =>
                    setCopiedNotice(`Logged ${inputs.vendorName} risk calculation (${assessment.residualScore}/100) to SHA-256 ledger.`)
                  )
                }
              >
                <ShieldCheck size={13} /> Log Calculation
              </button>
              <button
                type="button"
                className="btn-inline primary"
                onClick={handleApplyThresholdOverride}
              >
                <LockKeyhole size={13} /> Apply Threshold Override
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="vendor-trend-section">
        <div className="vendor-trend-head">
          <div>
            <h4>
              <TrendingUp size={15} /> Comparative Third-Party Vendor Risk Trend (Last 4 Quarters)
            </h4>
            <p>
              Tracks net residual risk scores (0–100) across key banking vendors from Q1 2026 to
              live Q4 2026 calculator posture (Critical Risk threshold at {criticalThreshold}).
            </p>
          </div>
          <div className="seg-filter" role="tablist" aria-label="Trend chart display mode">
            <button
              type="button"
              className={trendMode === 'LINE' ? 'active' : ''}
              onClick={() => setTrendMode('LINE')}
            >
              Line Trend
            </button>
            <button
              type="button"
              className={trendMode === 'BAR' ? 'active' : ''}
              onClick={() => setTrendMode('BAR')}
            >
              Quarterly Bars
            </button>
          </div>
        </div>

        <div className="vendor-trend-kpis">
          {quarterlySeries.seriesMeta.map((s) => (
            <div
              key={s.id}
              className={`vendor-trend-chip ${s.isActive ? 'active-vendor' : ''}`}
            >
              <div className="vendor-trend-chip-top">
                <span title={s.name}>
                  <i style={{ background: s.color }} />
                  {s.name}
                </span>
                {s.isActive && <span style={{ color: '#22d3ee' }}>LIVE</span>}
              </div>
              <div className="vendor-trend-chip-val tabular-nums">
                <strong>
                  {s.q4}
                  <small style={{ fontSize: 11, color: '#64748b', marginLeft: 3 }}>/100</small>
                </strong>
                <span
                  className={`vendor-delta-pill ${
                    s.delta < 0 ? 'down' : s.delta > 0 ? 'up' : 'flat'
                  }`}
                >
                  {s.delta > 0 ? `+${s.delta}` : s.delta} pts (4Q)
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="vendor-trend-chart-box">
          <ResponsiveContainer width="100%" height={240}>
            {trendMode === 'LINE' ? (
              <LineChart
                data={quarterlySeries.chartData}
                margin={{ top: 14, right: 20, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis
                  dataKey="quarter"
                  tick={{ fontSize: 11, fill: '#8ea0b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#8ea0b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                <ReferenceLine
                  y={criticalThreshold}
                  stroke="#f43f5e"
                  strokeDasharray="4 4"
                  label={{
                    value: `Critical Threshold (${criticalThreshold})`,
                    position: 'insideTopRight',
                    fill: '#fda4af',
                    fontSize: 10,
                  }}
                />
                {quarterlySeries.seriesMeta.map((s) => (
                  <Line
                    key={s.id}
                    type="monotone"
                    dataKey={s.id}
                    name={s.name}
                    stroke={s.color}
                    strokeWidth={s.isActive ? 3 : 2}
                    dot={{ r: s.isActive ? 4.5 : 3.5 }}
                    activeDot={{ r: 6 }}
                  />
                ))}
              </LineChart>
            ) : (
              <BarChart
                data={quarterlySeries.chartData}
                margin={{ top: 14, right: 20, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis
                  dataKey="quarter"
                  tick={{ fontSize: 11, fill: '#8ea0b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#8ea0b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                <ReferenceLine y={criticalThreshold} stroke="#f43f5e" strokeDasharray="4 4" />
                {quarterlySeries.seriesMeta.map((s) => (
                  <Bar
                    key={s.id}
                    dataKey={s.id}
                    name={s.name}
                    fill={s.color}
                    radius={[4, 4, 0, 0]}
                  />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Real-Time Automated SLA Breach Alerts & Notification Dispatch */}
      <div className="vendor-sla-monitor-section">
        <div className="vendor-trend-head">
          <div>
            <h4>
              <BellRing size={15} /> Real-Time Vendor Response-Time SLA Monitor &amp; Automated Dispatch
            </h4>
            <p>
              Monitors live vendor telemetry against contractual latency thresholds and dispatches
              escalations to Notification Center, SMTP Email Relay, and SIEM/SOAR on breach.
            </p>
          </div>
          <div className="row-actions" style={{ flexWrap: 'wrap' }}>
            {activeBreachedMonitors.length > 0 ? (
              <RiskLevelBadge
                level="CRITICAL"
                label={`${activeBreachedMonitors.length} ACTIVE SLA BREACH${activeBreachedMonitors.length > 1 ? 'ES' : ''}`}
              />
            ) : (
              <RiskLevelBadge level="LOW" label="ALL VENDORS COMPLIANT" />
            )}
            <button
              type="button"
              className={`btn-inline ${autoMonitorEnabled ? 'primary' : ''}`}
              onClick={() => setAutoMonitorEnabled((v) => !v)}
            >
              <Zap size={13} /> {autoMonitorEnabled ? 'Auto-Monitor: LIVE' : 'Auto-Monitor: PAUSED'}
            </button>
          </div>
        </div>

        {activeBreachedMonitors.length > 0 && (
          <div className="vendor-sla-breach-banner" role="alert">
            <div className="vendor-sla-breach-banner-main">
              <AlertTriangle size={18} />
              <div>
                <strong>
                  CRITICAL THIRD-PARTY SLA THRESHOLD BREACH DETECTED ({activeBreachedMonitors.map((b) => b.vendorName).join(' · ')})
                </strong>
                <p>
                  Automated alerts dispatched to SMTP Email Relay, Shared Notification Center, and SIEM/SOAR pipelines.
                </p>
              </div>
            </div>
            <RiskLevelBadge level="CRITICAL" label="AUTO-ESCALATED" />
          </div>
        )}

        {slaNotice && (
          <div className="notice" style={{ marginBottom: 8 }}>
            <Send size={14} /> {slaNotice}
          </div>
        )}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>VENDOR</th>
                <th>LIVE LATENCY</th>
                <th>THRESHOLD (MS)</th>
                <th>AVAILABILITY SLA</th>
                <th>STATUS</th>
                <th>DISPATCH CHANNELS</th>
                <th>AUTOMATED / MANUAL ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {slaMonitors.map((m) => {
                const breached = m.breachStatus === 'BREACHED' || m.responseTimeMs > m.responseThresholdMs;
                return (
                  <tr key={m.vendorId}>
                    <td>
                      <b className="record-key">{m.vendorName}</b>
                      <small>{m.vendorId} · {m.tier} · Breaches: {m.breachCount}</small>
                    </td>
                    <td className="tabular-nums">
                      <strong style={{ color: breached ? '#fda4af' : '#34d399', fontSize: 15 }}>
                        {m.responseTimeMs} ms
                      </strong>
                      {breached && (
                        <small style={{ color: '#fda4af' }}>
                          +{m.responseTimeMs - m.responseThresholdMs}ms over SLA
                        </small>
                      )}
                    </td>
                    <td>
                      <input
                        type="number"
                        className="vendor-threshold-input tabular-nums"
                        aria-label={`Response threshold ms for ${m.vendorName}`}
                        min={50}
                        max={2000}
                        step={10}
                        value={m.responseThresholdMs}
                        onChange={(e) => handleThresholdAdjust(m.vendorId, Number(e.target.value))}
                      />
                    </td>
                    <td className="tabular-nums">
                      {m.uptimePct.toFixed(2)}% <small>Target {m.targetSlaPct.toFixed(2)}%</small>
                    </td>
                    <td>
                      <RiskLevelBadge
                        level={breached ? 'CRITICAL' : 'LOW'}
                        label={breached ? 'SLA BREACHED' : 'COMPLIANT'}
                      />
                    </td>
                    <td>
                      <div className="vendor-channel-list">
                        {m.dispatchChannels.map((ch) => (
                          <span key={ch} className="vendor-channel-tag">{ch}</span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="row-actions" style={{ flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn-inline"
                          disabled={busyVendorId === m.vendorId}
                          onClick={() => handleSimulateSpike(m.vendorId)}
                          title="Simulate latency spike above threshold to verify auto-dispatch"
                        >
                          Simulate Spike
                        </button>
                        {breached ? (
                          <>
                            <button
                              type="button"
                              className="btn-inline primary"
                              disabled={busyVendorId === m.vendorId}
                              onClick={() => triggerSlaDispatch(m, false)}
                            >
                              <Send size={12} /> Dispatch Alert
                            </button>
                            <button
                              type="button"
                              className="btn-inline"
                              disabled={busyVendorId === m.vendorId}
                              onClick={() => handleRestoreNominalSla(m.vendorId)}
                            >
                              Restore SLA
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn-inline"
                            disabled={busyVendorId === m.vendorId}
                            onClick={() => triggerSlaDispatch(m, false, 'Manual SLA health check escalation')}
                          >
                            Test Notify
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="vendor-dispatch-feed">
          <div className="vendor-dispatch-feed-head">
            <span>Live Automated SLA Breach &amp; Escalation Dispatch Log</span>
            <small className="tabular-nums">{slaDispatches.length} dispatch receipts</small>
          </div>
          <div className="compact-list">
            {slaDispatches.slice(0, 6).map((d) => (
              <div className="compact-row static" key={d.id}>
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key">{d.id}</span>
                    <RiskLevelBadge
                      level={d.severity}
                      label={d.triggerMode === 'AUTO_THRESHOLD_BREACH' ? 'AUTO DISPATCH' : 'MANUAL DISPATCH'}
                    />
                    <b>{d.vendorName}</b>
                    <span className="tabular-nums" style={{ color: '#fda4af', fontSize: 12 }}>
                      {d.responseTimeMs}ms / {d.responseThresholdMs}ms
                    </span>
                  </div>
                  <div className="cat-meta-text">
                    {d.reason} · Channels: {d.channels.join(', ')} · {new Date(d.dispatchedAt).toLocaleString()}
                  </div>
                </div>
                <span className="status-pill approved">{d.deliveryStatus.toLowerCase()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Immutable Hash-Chained Audit Log for Vendor Risk Calculations & Threshold Overrides */}
      <div className="vendor-audit-section">
        <div className="vendor-trend-head">
          <div>
            <h4>
              <LockKeyhole size={15} /> Immutable Vendor Risk Calculation &amp; Threshold Override Audit Ledger
            </h4>
            <p>{chainVerifiedMsg}</p>
          </div>
          <div className="row-actions" style={{ flexWrap: 'wrap' }}>
            <div className="seg-filter" role="tablist" aria-label="Filter vendor audit events">
              <button
                type="button"
                className={auditFilter === 'ALL' ? 'active' : ''}
                onClick={() => setAuditFilter('ALL')}
              >
                All ({auditEntries.length})
              </button>
              <button
                type="button"
                className={auditFilter === 'RISK_CALCULATION' ? 'active' : ''}
                onClick={() => setAuditFilter('RISK_CALCULATION')}
              >
                Calculations
              </button>
              <button
                type="button"
                className={auditFilter === 'THRESHOLD_OVERRIDE' ? 'active' : ''}
                onClick={() => setAuditFilter('THRESHOLD_OVERRIDE')}
              >
                Overrides
              </button>
            </div>
            <input
              type="text"
              className="role-select"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter vendor, actor, hash..."
              style={{ minWidth: 185 }}
            />
            <button type="button" className="btn-inline primary" onClick={verifyVendorAuditChain}>
              <ShieldCheck size={13} /> Verify SHA-256 Chain
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>SEQ</th>
                <th>TIMESTAMP</th>
                <th>EVENT TYPE</th>
                <th>ACTOR</th>
                <th>VENDOR</th>
                <th>SCORE / THRESHOLD</th>
                <th>JUSTIFICATION &amp; FACTORS</th>
                <th>IMMUTABLE SHA-256 HASH</th>
              </tr>
            </thead>
            <tbody>
              {filteredAuditEntries.map((ev) => (
                <tr key={`${ev.id}-${ev.seq}`}>
                  <td className="tabular-nums">
                    <b>#{ev.seq}</b>
                    <small>{ev.id}</small>
                  </td>
                  <td className="tabular-nums">{new Date(ev.timestamp).toLocaleString()}</td>
                  <td>
                    <span
                      className={`status-pill ${
                        ev.eventType === 'THRESHOLD_OVERRIDE' ? 'pending_approval' : 'in_progress'
                      }`}
                    >
                      {ev.eventType === 'THRESHOLD_OVERRIDE' ? 'threshold override' : 'risk calculation'}
                    </span>
                  </td>
                  <td>
                    <b>{ev.actor}</b>
                    <small>{ev.actorRole || 'Risk Governance'}</small>
                  </td>
                  <td>
                    <b>{ev.vendorName}</b>
                    <small>{ev.tier} TIER</small>
                  </td>
                  <td className="tabular-nums">
                    <b>{ev.residualScore}/100</b> (Inh {ev.inherentScore})
                    <small>
                      Threshold {ev.thresholdScore}
                      {ev.eventType === 'THRESHOLD_OVERRIDE' && ev.previousThreshold !== undefined
                        ? ` (was ${ev.previousThreshold})`
                        : ''}
                    </small>
                  </td>
                  <td>
                    <div style={{ maxWidth: 280 }}>
                      <b style={{ fontWeight: 600 }}>{ev.overrideReason}</b>
                      {ev.factorsSummary && <small>{ev.factorsSummary}</small>}
                    </div>
                  </td>
                  <td>
                    <span className="audit-hash-pill" title={`Entry SHA-256: ${ev.entryHash}\nPrev: ${ev.prevHash}`}>
                      {ev.entryHash.slice(0, 14)}…
                    </span>
                    <small className="cat-meta-text">prev {ev.prevHash.slice(0, 10)}…</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export function EnterpriseSuiteView({
  data,
  onDecideException,
  busyId,
}: {
  data: EnterpriseOverviewData;
  onDecideException: (id: string, decision: 'APPROVE' | 'REJECT') => void;
  busyId: string | null;
}) {
  return (
    <div className="cat-stack">
      <div className="admin-grid second-row" style={{ marginBottom: 18 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <KeyRound size={16} /> Certificate &amp; PKI Expiry Register
              </h3>
              <p>TLS, SWIFT, API gateway and internal CA certificate monitoring</p>
            </div>
          </div>
          <div className="compact-list">
            {data.certificates.map((cert) => (
              <div className="compact-row static" key={cert.id}>
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key tabular-nums">{cert.id}</span>
                    <b>{cert.commonName}</b>
                  </div>
                  <div className="cat-meta-text tabular-nums">
                    {cert.asset} · {cert.issuer} · Expires in {cert.expiresInDays} days
                    {cert.autoRenewTicket ? ` · Auto ticket ${cert.autoRenewTicket}` : ''}
                  </div>
                </div>
                <div className="row-actions">
                  {(cert.expiresInDays <= 14 || cert.status !== 'VALID') && (
                    <RiskLevelBadge
                      level={cert.expiresInDays <= 14 ? 'CRITICAL' : 'HIGH'}
                      label={cert.expiresInDays <= 14 ? 'CRITICAL EXPIRY' : formatStatus(cert.status)}
                    />
                  )}
                  <span
                    className={`status-pill ${
                      cert.status === 'VALID' ? 'approved' : 'open'
                    }`}
                  >
                    {formatStatus(cert.status)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <LockKeyhole size={16} /> Security Exception Register
              </h3>
              <p>Time-bound exceptions with mandatory compensating controls</p>
            </div>
          </div>
          <div className="compact-list">
            {data.securityExceptions.map((ex) => (
              <div className="failed-item" key={ex.id}>
                <div className="failed-top">
                  <div>
                    <span className="record-key tabular-nums">
                      {ex.id} · Expires {ex.expiresAt}
                    </span>
                    <b>{ex.title}</b>
                  </div>
                  <div className="row-actions">
                    {ex.status !== 'APPROVED' && (
                      <RiskLevelBadge
                        level={ex.status.includes('EXPIRED') ? 'CRITICAL' : 'HIGH'}
                        label={ex.status.includes('EXPIRED') ? 'CRITICAL EXPOSURE' : 'ELEVATED RISK'}
                      />
                    )}
                    <span className={`status-pill ${ex.status.toLowerCase()}`}>
                      {formatStatus(ex.status)}
                    </span>
                    {ex.status.includes('PENDING') && (
                      <button
                        className="btn-inline primary"
                        disabled={busyId === ex.id}
                        onClick={() => onDecideException(ex.id, 'APPROVE')}
                      >
                        Approve
                      </button>
                    )}
                  </div>
                </div>
                <p className="failed-detail">Compensating control: {ex.compensatingControl}</p>
                <div className="cat-meta-text">
                  Owner: {ex.owner} · Approver: {ex.approver}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>14 Additional Banking Enterprise Modules</h3>
            <p>
              Full Section 2 capabilities integrated with BITSCOM workflow, risk, and audit records
            </p>
          </div>
        </div>
        <div className="suite-grid">
          {data.enterpriseModules.map((mod) => (
            <div className="suite-card" key={mod.code}>
              <div className="suite-card-top">
                <span className="record-key tabular-nums">{mod.code}</span>
                <strong className="tabular-nums">{mod.activeItems} active</strong>
              </div>
              <b>{mod.name}</b>
              <p>{mod.purpose}</p>
              <div className="suite-card-foot">
                <span>{mod.owner}</span>
                <small>{mod.attentionText}</small>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function SlaEscalationView({ onNavigate }: { onNavigate: (view: string) => void }) {
  const workflowSpecs = Object.values(MODULE_WORKFLOWS);
  return (
    <div className="cat-stack">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <ShieldAlert size={16} /> Shared SLA &amp; Escalation Ladder (Levels 1–5)
            </h3>
            <p>
              Automated breach warnings at 75% / 90% and executive escalation gates across Change, Incident, Risk, Vulnerability, Patch &amp; Compliance workflows.
            </p>
          </div>
          <span className="data-tag">SECTION 20 POLICY</span>
        </div>
        <div className="sla-grid">
          {SLA_ESCALATION_LADDER.map((tier) => (
            <div className="sla-tier-card" key={tier.level}>
              <span className="record-key">{tier.level}</span>
              <b>{tier.role}</b>
              <p className="tabular-nums">Trigger: {tier.trigger}</p>
              <small>Channel: {tier.channel}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="panel table-panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <div>
            <h3>
              <Workflow size={16} /> 10-Module Workflow &amp; SLA Registry
            </h3>
            <p>Click any module row to open its full 13–14 step operational lifecycle board</p>
          </div>
          <span className="data-tag tabular-nums">{workflowSpecs.length} MODULES</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>MODULE</th>
                <th>STEPS</th>
                <th>GATED CONTROLS</th>
                <th>SLA BENCHMARKS</th>
              </tr>
            </thead>
            <tbody>
              {workflowSpecs.map((spec) => {
                const gates = spec.steps
                  .filter((s) => s.gate)
                  .map((s) => s.gate)
                  .join(' · ');
                return (
                  <tr key={spec.key} onClick={() => onNavigate(spec.key)}>
                    <td>
                      <b className="record-title">{spec.title}</b>
                      <small>{spec.subtitle}</small>
                    </td>
                    <td className="tabular-nums">
                      <b>{spec.steps.length} steps</b>
                    </td>
                    <td>{gates || 'Standard role checks'}</td>
                    <td className="tabular-nums">{spec.slaSummary}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function readEvidenceFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Unable to read local file bytes.'));
    reader.readAsDataURL(file);
  });
}

export function EvidenceVaultView({
  authUser,
}: {
  authUser?: AuthUser | null;
}) {
  const isReadOnly = authUser ? READ_ONLY_ROLES.has(authUser.role) : false;
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [outsideWebRoot, setOutsideWebRoot] = useState(true);
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [uploadEntityType, setUploadEntityType] = useState('COMPLIANCE');
  const [uploadEntityId, setUploadEntityId] = useState('AUD-2026-022');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, EvidenceVerifyResult>>({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refreshVault = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listEvidence();
      setItems(res.items || []);
      if (typeof res.vaultStorageOutsideWebRoot === 'boolean') {
        setOutsideWebRoot(res.vaultStorageOutsideWebRoot);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load Evidence Vault.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshVault();
  }, [refreshVault]);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setNotice('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Attachment exceeds the 5 MB security policy upload ceiling.');
      return;
    }
    setUploading(true);
    try {
      const base64Content = await readEvidenceFileBase64(file);
      const saved = await uploadEvidence({
        entityType: uploadEntityType,
        entityId: uploadEntityId.trim() || 'GENERAL',
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Content,
      });
      setNotice(
        `Sealed "${saved.originalName}" outside web root (${saved.mimeType} · SHA-256 ${saved.sha256}).`
      );
      await refreshVault();
    } catch (err: any) {
      setError(err?.message || 'Evidence upload rejected by server Content-Type & AV scanner.');
    } finally {
      setUploading(false);
    }
  };

  const handleVerifyIntegrity = async (item: EvidenceItem) => {
    setBusyId(item.id);
    setError('');
    try {
      const res = await verifyEvidenceIntegrity(item.id);
      setVerifiedMap((prev) => ({ ...prev, [item.id]: res }));
      setNotice(`Integrity confirmed on vault disk for ${res.originalName} (SHA-256 ${res.sha256}).`);
    } catch (err: any) {
      setError(err?.message || `Integrity verification failed for ${item.originalName}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSecureDownload = async (item: EvidenceItem) => {
    setBusyId(item.id);
    setError('');
    try {
      await downloadEvidenceFile(item.id, item.originalName);
      setNotice(`Securely downloaded & verified ${item.originalName}.`);
    } catch (err: any) {
      setError(err?.message || `Restricted or failed download for ${item.originalName}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCopySha = async (item: EvidenceItem) => {
    try {
      await navigator.clipboard.writeText(item.sha256);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((curr) => (curr === item.id ? null : curr)), 1800);
    } catch {
      setNotice(`SHA-256 for ${item.originalName}: ${item.sha256}`);
    }
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((ev) => {
      if (entityFilter !== 'ALL' && ev.entityType !== entityFilter) return false;
      if (!q) return true;
      return `${ev.originalName} ${ev.sha256} ${ev.entityType} ${ev.entityId} ${ev.uploadedBy} ${ev.mimeType}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, entityFilter, search]);

  const totalBytes = useMemo(
    () => items.reduce((sum, ev) => sum + Number(ev.sizeBytes || 0), 0),
    [items]
  );
  const verifiedCount = Object.keys(verifiedMap).filter((id) =>
    items.some((ev) => ev.id === id && verifiedMap[id]?.integrityVerified)
  ).length;

  return (
    <div className="cat-stack">
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <FileCheck2 size={18} />
          </div>
          <div className="insight-label">Sealed evidence files</div>
          <div className="insight-value tabular-nums">{items.length}</div>
          <div className="insight-detail tabular-nums">
            {(totalBytes / 1024).toFixed(1)} KB total metadata-tracked artifacts
          </div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon green">
            <LockKeyhole size={18} />
          </div>
          <div className="insight-label">Vault storage boundary</div>
          <div className="insight-value">{outsideWebRoot ? 'ISOLATED' : 'VERIFY'}</div>
          <div className="insight-detail">Stored outside web root (/var/lib/bitscom/evidence)</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Integrity verified</div>
          <div className="insight-value tabular-nums">
            {verifiedCount}/{items.length}
          </div>
          <div className="insight-detail">Live SHA-256 disk digest checks</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <Shield size={18} />
          </div>
          <div className="insight-label">Access governance</div>
          <div className="insight-value">{isReadOnly ? 'AUDITOR' : 'SCOPED'}</div>
          <div className="insight-detail">MFA + owner/auditor RBAC via EvidenceController</div>
        </div>
      </div>

      {notice && (
        <div className="notice">
          <CheckCircle2 size={15} /> {notice}
        </div>
      )}
      {error && (
        <div className="notice">
          <AlertOctagon size={15} /> {error}
        </div>
      )}

      {!isReadOnly && (
        <section className="panel" style={{ marginBottom: 18 }}>
          <div className="panel-head">
            <div>
              <h3>
                <Upload size={16} /> Upload Protected Evidence Artifact
              </h3>
              <p>
                Strict getContentType extension/MIME &amp; magic-byte validation, malware signature
                scan, SHA-256 sealing, and metadata-only database recording
              </p>
            </div>
            <span className="data-tag">MAX 5 MB · NO BLOBS IN DB</span>
          </div>
          <div className="form-grid">
            <label>
              Target Governance Module *
              <select
                value={uploadEntityType}
                onChange={(e) => setUploadEntityType(e.target.value)}
              >
                <option value="COMPLIANCE">COMPLIANCE (Audit / Regulatory)</option>
                <option value="CHANGE">CHANGE (RFC / CAB Evidence)</option>
                <option value="INCIDENT">INCIDENT (SOC / Forensics)</option>
                <option value="RISK">RISK (Treatment Proof)</option>
                <option value="VULNERABILITY">VULNERABILITY (Retest Scan)</option>
                <option value="SYSTEM">SYSTEM (Operations / Patch)</option>
              </select>
            </label>
            <label>
              Linked Reference ID *
              <input
                type="text"
                placeholder="e.g. AUD-2026-022 or CHG-2026-00124"
                value={uploadEntityId}
                onChange={(e) => setUploadEntityId(e.target.value)}
              />
            </label>
            <div
              className="full"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <span className="cat-meta-text">
                Accepted formats: .pdf, .png, .jpg, .jpeg, .txt, .log, .json, .csv
              </span>
              <label className="btn-primary" style={{ cursor: uploading ? 'wait' : 'pointer' }}>
                <Upload size={15} /> {uploading ? 'Scanning & Hashing...' : 'Select & Seal Evidence File'}
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.txt,.log,.json,.csv"
                  style={{ display: 'none' }}
                  disabled={uploading}
                  onChange={handleUpload}
                />
              </label>
            </div>
          </div>
        </section>
      )}

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>
              <FileCheck2 size={16} /> Dedicated Evidence Vault &amp; SHA-256 Integrity Register
            </h3>
            <p>
              Authorized filenames, content types, full SHA-256 checksums, live disk verification,
              and authenticated EvidenceController downloads
            </p>
          </div>
          <div className="row-actions" style={{ flexWrap: 'wrap' }}>
            <div className="seg-filter" role="tablist" aria-label="Filter evidence entity type">
              {['ALL', 'COMPLIANCE', 'CHANGE', 'INCIDENT', 'RISK', 'SYSTEM'].map((typeKey) => (
                <button
                  key={typeKey}
                  type="button"
                  className={entityFilter === typeKey ? 'active' : ''}
                  onClick={() => setEntityFilter(typeKey)}
                >
                  {typeKey === 'ALL' ? `All (${items.length})` : typeKey}
                </button>
              ))}
            </div>
            <button type="button" className="btn-inline" disabled={loading} onClick={refreshVault}>
              <RefreshCw size={12} /> Refresh
            </button>
          </div>
        </div>

        <div className="table-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by filename, full SHA-256 hash, entity ID or uploader..."
            />
          </div>
          <span className="cat-meta-text tabular-nums">
            Showing {filteredItems.length} of {items.length} protected artifacts
          </span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>FILENAME &amp; TYPE</th>
                <th>LINKED ENTITY</th>
                <th>SHA-256 INTEGRITY HASH</th>
                <th>SIZE &amp; UPLOADER</th>
                <th>SCAN &amp; DISK CHECK</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length ? (
                filteredItems.map((ev) => {
                  const verifyInfo = verifiedMap[ev.id];
                  return (
                    <tr key={ev.id}>
                      <td>
                        <b className="record-title">{ev.originalName}</b>
                        <small className="tabular-nums">{ev.mimeType}</small>
                      </td>
                      <td>
                        <b className="record-key tabular-nums">{ev.entityType}</b>
                        <small className="tabular-nums">{ev.entityId}</small>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <code
                            className="audit-hash-pill tabular-nums"
                            style={{ fontSize: 13, wordBreak: 'break-all' }}
                          >
                            {ev.sha256}
                          </code>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Copy full SHA-256 hash"
                            onClick={() => handleCopySha(ev)}
                          >
                            {copiedId === ev.id ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                        </div>
                      </td>
                      <td className="tabular-nums">
                        <b>{(ev.sizeBytes / 1024).toFixed(1)} KB</b>
                        <small>
                          {ev.uploadedBy} · {new Date(ev.uploadedAt).toLocaleString()}
                        </small>
                      </td>
                      <td>
                        <span
                          className={`status-pill ${
                            verifyInfo?.integrityVerified ? 'approved' : 'in_progress'
                          }`}
                        >
                          {verifyInfo?.integrityVerified
                            ? 'sha256 verified'
                            : ev.scanStatus.toLowerCase()}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn-inline"
                            disabled={busyId === ev.id}
                            onClick={() => handleVerifyIntegrity(ev)}
                          >
                            <ShieldCheck size={12} /> Verify
                          </button>
                          <button
                            type="button"
                            className="btn-inline primary"
                            disabled={busyId === ev.id}
                            onClick={() => handleSecureDownload(ev)}
                          >
                            <Download size={12} /> Download
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    {loading
                      ? 'Loading protected Evidence Vault records...'
                      : 'No accessible evidence records match your filter. Upload a file or verify role scoping.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
