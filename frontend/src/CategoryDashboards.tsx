import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  CloudCog,
  Flame,
  GitPullRequest,
  LockKeyhole,
  Play,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Timer,
  TrendingUp,
  Workflow,
  X,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CabChangeItem,
  DashboardCategoriesData,
  SocAlert,
  WorkRecord,
} from './api';
import { AutomationRule, BankIntegration, WorkflowEntityDomain } from './enterpriseApi';
import {
  ExposureMode,
  getRiskCategory,
  getRiskCategoryColor,
  getRiskCoordinates,
  HeatmapCellContext,
  HeatmapSelection,
  RiskBand,
  RiskImpactHeatmap,
} from './RiskImpactHeatmap';
import {
  getIncidentBucketKey,
  IncidentScope,
  resolveIncidentSeverity,
  SocHeatmapCellContext,
  SocHeatmapSelection,
  SocIncidentHeatmap,
  TimeGranularity,
} from './SocIncidentHeatmap';
import { TelemetryCommandDeck } from './TelemetryCommandDeck';
import { calcPctDelta, TrendIndicator } from './TrendIndicator';
import { WorkflowCycleStepper } from './WorkflowCycleStepper';
import { inferWorkflowStep, MODULE_WORKFLOWS } from './workflows';

const DARK_TOOLTIP = {
  backgroundColor: '#0d1523',
  borderRadius: 8,
  border: '1px solid #24354e',
  fontSize: 11,
  color: '#e2e8f0',
};

export type DashboardCategory = 'EXECUTIVE' | 'SOC' | 'CHANGE_DASH' | 'RISK_DASH';

function formatShortWindow(start?: string, end?: string) {
  if (!start) return 'Window TBD';
  const s = new Date(start);
  const datePart = s.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const startTime = s.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (!end) return `${datePart} · ${startTime}`;
  const e = new Date(end);
  const endTime = e.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${datePart} · ${startTime}–${endTime}`;
}

function formatAge(iso: string) {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function formatLabel(value: string) {
  return value.replaceAll('_', ' ').toLowerCase();
}

export function ExecutiveDashboard({
  data,
  onNavigate,
}: {
  data: DashboardCategoriesData['executive'];
  onNavigate: (target: string) => void;
}) {
  const prevMonth =
    data.postureTrend.length >= 2
      ? data.postureTrend[data.postureTrend.length - 2]
      : { month: 'Oct', posture: 83, compliance: 90, openRisks: 7 };
  const prevPeriodLabel = `vs ${prevMonth.month}`;

  return (
    <div className="cat-stack">
      <div className="insight-grid">
        <button className="insight-card" onClick={() => onNavigate('COMPLIANCE')}>
          <div className="insight-icon blue">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Security posture</div>
          <div className="insight-value tabular-nums">{data.postureScore}%</div>
          <TrendIndicator
            changePct={calcPctDelta(data.postureScore, prevMonth.posture)}
            higherIsBetter={true}
            period={prevPeriodLabel}
          />
          <div className="insight-detail">Weighted control &amp; risk index</div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>

        <button className="insight-card" onClick={() => onNavigate('RISK_DASH')}>
          <div className="insight-icon purple">
            <ShieldAlert size={18} />
          </div>
          <div className="insight-label">Major open risks</div>
          <div className="insight-value tabular-nums">{data.majorRisksCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.majorRisksCount, prevMonth.openRisks)}
            higherIsBetter={false}
            period={prevPeriodLabel}
          />
          <div className="insight-detail">Critical &amp; high residual exposure</div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>

        <button className="insight-card" onClick={() => onNavigate('SOC')}>
          <div className="insight-icon red">
            <AlertOctagon size={18} />
          </div>
          <div className="insight-label">Active incidents</div>
          <div className="insight-value tabular-nums">{data.activeIncidentsCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.activeIncidentsCount, 9)}
            higherIsBetter={false}
            period="vs prev 7d"
          />
          <div className="insight-detail tabular-nums">
            {data.criticalIncidentsCount} critical / high priority
          </div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>

        <button className="insight-card" onClick={() => onNavigate('COMPLIANCE')}>
          <div className="insight-icon green">
            <ClipboardCheck size={18} />
          </div>
          <div className="insight-label">Compliance readiness</div>
          <div className="insight-value tabular-nums">{data.compliancePct}%</div>
          <TrendIndicator
            changePct={calcPctDelta(data.compliancePct, prevMonth.compliance)}
            higherIsBetter={true}
            period={prevPeriodLabel}
          />
          <div className="insight-detail tabular-nums">
            {data.passedControls} of {data.totalControls} controls passing
          </div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>
      </div>

      <div className="admin-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <TrendingUp size={16} /> Security posture &amp; compliance trajectory
              </h3>
              <p>Six-month governance index across enterprise controls and risk closure</p>
            </div>
            <span className="cat-meta-text">Monthly · Tabular index</span>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={data.postureTrend} margin={{ top: 12, right: 16, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="postureGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2866d8" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2866d8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="complianceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#29bd83" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#29bd83" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <YAxis domain={[50, 100]} tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Area
                  type="monotone"
                  dataKey="posture"
                  name="Posture %"
                  stroke="#2866d8"
                  strokeWidth={2.2}
                  fill="url(#postureGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="compliance"
                  name="Compliance %"
                  stroke="#29bd83"
                  strokeWidth={2}
                  fill="url(#complianceGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Shield size={16} /> Regulatory compliance posture
              </h3>
              <p>Control effectiveness across banking frameworks</p>
            </div>
            <button className="text-btn" onClick={() => onNavigate('COMPLIANCE')}>
              Audit view <ArrowUpRight size={14} />
            </button>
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
                  <div className="framework-score tabular-nums">
                    <strong>{fw.readinessPct}%</strong>
                    <small>
                      {fw.passedControls}/{fw.totalControls}
                    </small>
                  </div>
                </div>
                <div className="progress-track">
                  <span
                    className={
                      fw.readinessPct >= 90
                        ? 'bar-green'
                        : fw.readinessPct >= 85
                        ? 'bar-blue'
                        : 'bar-amber'
                    }
                    style={{ width: `${fw.readinessPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <ShieldAlert size={16} /> Major risks requiring executive oversight
              </h3>
              <p>Critical and high-impact open risks across banking services</p>
            </div>
            <button className="text-btn" onClick={() => onNavigate('RISK_DASH')}>
              Risk dashboard <ArrowRight size={14} />
            </button>
          </div>
          <div className="compact-list">
            {data.majorRisks.map((risk) => (
              <button
                key={risk.id}
                className="compact-row"
                onClick={() => onNavigate('RISK_DASH')}
              >
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key tabular-nums">{risk.recordKey}</span>
                    <b>{risk.title}</b>
                  </div>
                  <span className="cat-meta-text">
                    {risk.service || 'Enterprise'} · {risk.owner || 'Unassigned'} · Treatment{' '}
                    {risk.treatmentProgress ?? 40}%
                  </span>
                </div>
                <span className={`priority ${risk.priority.toLowerCase()}`}>
                  <i />
                  {risk.priority}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <AlertOctagon size={16} /> Active security &amp; service incidents
              </h3>
              <p>Live operational disruptions and SOC investigations</p>
            </div>
            <button className="text-btn" onClick={() => onNavigate('SOC')}>
              SOC dashboard <ArrowRight size={14} />
            </button>
          </div>
          <div className="compact-list">
            {data.priorityIncidents.map((inc) => (
              <button
                key={inc.id}
                className="compact-row"
                onClick={() => onNavigate('SOC')}
              >
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key tabular-nums">{inc.recordKey}</span>
                    <b>{inc.title}</b>
                  </div>
                  <span className="cat-meta-text">
                    {inc.service || 'Infrastructure'} · {inc.owner || 'SOC'} ·{' '}
                    {formatLabel(inc.status)}
                  </span>
                </div>
                <span className={`priority ${inc.priority.toLowerCase()}`}>
                  <i />
                  {inc.priority}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function SocDashboard({
  data,
  onAlertAction,
  onUpdateIncidentStatus,
  onAdvanceWorkflow,
  securityOps,
  onRunAutomation,
  busyId,
  onNavigate,
}: {
  data: DashboardCategoriesData['soc'];
  onAlertAction: (id: string, action: 'ACKNOWLEDGE' | 'CONTAIN' | 'ESCALATE') => void;
  onUpdateIncidentStatus?: (incident: WorkRecord, nextStatus: string) => void;
  onAdvanceWorkflow?: (domain: WorkflowEntityDomain, id: string | number, stepIndex: number) => Promise<void>;
  securityOps?: {
    integrations: BankIntegration[];
    automationRules: AutomationRule[];
  };
  onRunAutomation?: (id: string) => void;
  busyId: string | null;
  onNavigate: (target: string) => void;
}) {
  const [alertFilter, setAlertFilter] = useState<'ALL' | 'UNACKNOWLEDGED' | 'INVESTIGATING' | 'CONTAINED'>('ALL');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [granularity, setGranularity] = useState<TimeGranularity>('SHIFT_4H');
  const [incidentScope, setIncidentScope] = useState<IncidentScope>('ALL');
  const [heatmapSelection, setHeatmapSelection] = useState<SocHeatmapSelection>(null);
  const [incidentFilter, setIncidentFilter] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>('ALL');
  const [incidentModal, setIncidentModal] = useState<{
    context: SocHeatmapCellContext;
    selectedIncidentId: number;
  } | null>(null);

  const alertStepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const a of data.alerts) {
      const s = inferWorkflowStep('SECURITY_OPS', a.status, a.workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [data.alerts]);

  const filteredAlerts = useMemo(() => {
    return data.alerts.filter((a) => {
      if (selectedStep !== null && inferWorkflowStep('SECURITY_OPS', a.status, a.workflowStep) !== selectedStep) {
        return false;
      }
      if (alertFilter !== 'ALL' && a.status !== alertFilter) return false;
      return true;
    });
  }, [data.alerts, alertFilter, selectedStep]);

  const activeAlertModal = useMemo(
    () => data.alerts.find((a) => a.id === selectedAlertId) ?? null,
    [data.alerts, selectedAlertId]
  );

  const visibleIncidents = useMemo(() => {
    const base =
      incidentScope === 'ACTIVE'
        ? data.incidents.filter((i) => !['CLOSED', 'RESOLVED', 'REJECTED'].includes(i.status))
        : data.incidents;

    return base.filter((inc) => {
      if (heatmapSelection) {
        const sev = resolveIncidentSeverity(inc);
        const bucketKey = getIncidentBucketKey(inc, heatmapSelection.granularity);
        if (heatmapSelection.kind === 'CELL') {
          return sev === heatmapSelection.severity && bucketKey === heatmapSelection.bucketKey;
        }
        if (heatmapSelection.kind === 'BUCKET') {
          return bucketKey === heatmapSelection.bucketKey;
        }
        return sev === heatmapSelection.severity;
      }
      if (incidentFilter === 'ACTIVE') {
        return !['CLOSED', 'RESOLVED', 'REJECTED'].includes(inc.status);
      }
      if (incidentFilter === 'RESOLVED') {
        return ['CLOSED', 'RESOLVED'].includes(inc.status);
      }
      return true;
    });
  }, [data.incidents, incidentScope, heatmapSelection, incidentFilter]);

  const modalIncidents = useMemo(() => {
    if (!incidentModal) return [];
    const byId = new Map(data.incidents.map((inc) => [inc.id, inc]));
    return incidentModal.context.incidents.map((orig) => byId.get(orig.id) ?? orig);
  }, [incidentModal, data.incidents]);

  const activeModalIncident = useMemo(() => {
    if (!incidentModal || !modalIncidents.length) return null;
    return modalIncidents.find((i) => i.id === incidentModal.selectedIncidentId) ?? modalIncidents[0];
  }, [incidentModal, modalIncidents]);

  return (
    <div className="cat-stack">
      <WorkflowCycleStepper
        domain="SECURITY_OPS"
        variant="board"
        stepCounts={alertStepCounts}
        selectedFilterStep={selectedStep}
        onSelectStep={setSelectedStep}
      />
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon red">
            <Flame size={18} />
          </div>
          <div className="insight-label">Open security alerts</div>
          <div className="insight-value tabular-nums">{data.openAlertsCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.openAlertsCount, 6)}
            higherIsBetter={false}
            period="vs prev 7d"
          />
          <div className="insight-detail tabular-nums">
            {data.totalAlertsCount} total detections in queue
          </div>
        </div>

        <button className="insight-card" onClick={() => onNavigate('INCIDENT')}>
          <div className="insight-icon amber">
            <AlertOctagon size={18} />
          </div>
          <div className="insight-label">Critical / high incidents</div>
          <div className="insight-value tabular-nums">{data.criticalHighIncidentsCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.criticalHighIncidentsCount, 6)}
            higherIsBetter={false}
            period="vs prev 7d"
          />
          <div className="insight-detail tabular-nums">
            {data.activeIncidentsCount} total active incidents
          </div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>

        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <Timer size={18} />
          </div>
          <div className="insight-label">Mean time to detect</div>
          <div className="insight-value tabular-nums">{data.mttdMinutes}m</div>
          <TrendIndicator
            changePct={calcPctDelta(data.mttdMinutes, 9)}
            higherIsBetter={false}
            period="vs prev 7d"
          />
          <div className="insight-detail">Target &le; 15m across SIEM/EDR</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon green">
            <Clock3 size={18} />
          </div>
          <div className="insight-label">Mean time to respond</div>
          <div className="insight-value tabular-nums">{data.mttrMinutes}m</div>
          <TrendIndicator
            changePct={calcPctDelta(data.mttrMinutes, 42)}
            higherIsBetter={false}
            period="vs prev 7d"
          />
          <div className="insight-detail tabular-nums">
            {data.slaCompliancePct}% within SLA target
          </div>
        </div>
      </div>

      <SocIncidentHeatmap
        incidents={data.incidents}
        shiftWindows={data.shiftWindows}
        timeBuckets7d={data.timeBuckets7d}
        selection={heatmapSelection}
        onSelect={setHeatmapSelection}
        granularity={granularity}
        onGranularityChange={setGranularity}
        scope={incidentScope}
        onScopeChange={setIncidentScope}
        onOpenIncidentModal={(ctx, focused) =>
          setIncidentModal({
            context: ctx,
            selectedIncidentId: focused?.id ?? ctx.incidents[0]?.id,
          })
        }
      />

      <div className="admin-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <ShieldAlert size={16} /> 7-day alert &amp; incident severity volume
              </h3>
              <p>Daily detections grouped by severity across banking telemetry</p>
            </div>
            <span className="cat-meta-text">Critical · High · Medium</span>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={data.responseTrend} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Bar dataKey="critical" name="Critical" stackId="sev" fill="#df6269" radius={[0, 0, 0, 0]} />
                <Bar dataKey="high" name="High" stackId="sev" fill="#e6a34e" radius={[0, 0, 0, 0]} />
                <Bar dataKey="medium" name="Medium" stackId="sev" fill="#5282ca" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Timer size={16} /> Severity &amp; response SLA breakdown
              </h3>
              <p>Alert distribution and incident containment metrics</p>
            </div>
          </div>
          <div className="severity-list">
            {data.severityBreakdown.map((row) => (
              <div className="severity-row" key={row.severity}>
                <div className="severity-meta">
                  <span className={`priority ${row.severity.toLowerCase()}`}>
                    <i />
                    {row.severity}
                  </span>
                  <span className="cat-meta-text tabular-nums">
                    {row.alerts} alerts · {row.incidents} incidents
                  </span>
                </div>
                <div className="progress-track">
                  <span
                    className={
                      row.severity === 'CRITICAL'
                        ? 'bar-red'
                        : row.severity === 'HIGH'
                        ? 'bar-amber'
                        : row.severity === 'MEDIUM'
                        ? 'bar-blue'
                        : 'bar-green'
                    }
                    style={{ width: `${Math.min(100, Math.max(8, (row.alerts + row.incidents) * 16))}%` }}
                  />
                </div>
              </div>
            ))}
            <div className="sla-summary-grid">
              <div>
                <b className="tabular-nums">{data.mttdMinutes} min</b>
                <small>Avg detection (MTTD)</small>
              </div>
              <div>
                <b className="tabular-nums">{data.mttrMinutes} min</b>
                <small>Avg containment (MTTR)</small>
              </div>
              <div>
                <b className="tabular-nums">{data.slaCompliancePct}%</b>
                <small>SLA target met</small>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>
              <AlertOctagon size={16} /> Incident timeline &amp; peak period explorer
            </h3>
            <p>
              {heatmapSelection?.kind === 'CELL'
                ? `Filtered to ${heatmapSelection.severity.toLowerCase()} incidents in ${heatmapSelection.bucketKey} · Click any row to inspect`
                : heatmapSelection?.kind === 'BUCKET'
                ? `Filtered to time window ${heatmapSelection.bucketKey} · ${visibleIncidents.length} matching incidents`
                : heatmapSelection?.kind === 'SEVERITY'
                ? `Filtered to ${heatmapSelection.severity.toLowerCase()} severity tier · ${visibleIncidents.length} incidents`
                : 'Security incidents plotted on the severity-time heatmap above · Click any row to inspect'}
            </p>
          </div>
          <div className="heatmap-head-controls">
            <div className="seg-filter" role="tablist" aria-label="Filter incidents">
              {(['ALL', 'ACTIVE', 'RESOLVED'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={!heatmapSelection && incidentFilter === mode ? 'active' : ''}
                  onClick={() => {
                    setHeatmapSelection(null);
                    setIncidentFilter(mode);
                  }}
                >
                  {mode === 'ALL'
                    ? `All (${data.incidents.length})`
                    : mode === 'ACTIVE'
                    ? `Active (${data.activeIncidentsCount})`
                    : 'Resolved'}
                </button>
              ))}
            </div>
            {heatmapSelection && (
              <button
                type="button"
                className="btn-inline"
                onClick={() => setHeatmapSelection(null)}
              >
                <X size={12} /> Clear filter
              </button>
            )}
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>INCIDENT</th>
                <th>TITLE &amp; ASSET</th>
                <th>SEVERITY</th>
                <th>TIME WINDOW</th>
                <th>MTTR / SLA</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {visibleIncidents.length ? (
                visibleIncidents.map((inc) => {
                  const slaTarget = inc.slaTargetMinutes ?? 120;
                  const mttr = inc.mttrMinutes ?? 30;
                  const withinSla = mttr <= slaTarget;
                  return (
                    <tr
                      key={inc.id}
                      onClick={() =>
                        setIncidentModal({
                          context: {
                            title: `${resolveIncidentSeverity(inc)} · ${
                              inc.shiftWindow || getIncidentBucketKey(inc, granularity)
                            } UTC`,
                            subtitle: `${inc.service || 'Security'} · ${
                              visibleIncidents.length
                            } matching incident${visibleIncidents.length === 1 ? '' : 's'}`,
                            severity: resolveIncidentSeverity(inc),
                            weightedScore: 0,
                            incidents: visibleIncidents,
                          },
                          selectedIncidentId: inc.id,
                        })
                      }
                    >
                      <td>
                        <b className="record-key tabular-nums">{inc.recordKey}</b>
                        <small>{inc.owner || 'SOC Tier 2'}</small>
                      </td>
                      <td>
                        <b className="record-title">{inc.title}</b>
                        <small>
                          {inc.affectedAsset || 'Core Infra'} · {inc.service || 'Security'}
                        </small>
                      </td>
                      <td>
                        <span className={`priority ${inc.priority.toLowerCase()}`}>
                          <i />
                          {inc.priority}
                        </span>
                      </td>
                      <td>
                        <span className="tabular-nums">
                          {inc.shiftWindow || getIncidentBucketKey(inc, 'SHIFT_4H')} UTC
                        </span>
                        <small className="tabular-nums">
                          {inc.dayKey || inc.createdAt.slice(0, 10)} · {formatAge(inc.createdAt)}
                        </small>
                      </td>
                      <td>
                        <b className={`tabular-nums ${withinSla ? 'green-text' : 'red-text'}`}>
                          {mttr}m / {slaTarget}m SLA
                        </b>
                        <small className="tabular-nums">MTTD {inc.mttdMinutes ?? 5}m</small>
                      </td>
                      <td>
                        <span className={`status-pill ${inc.status.toLowerCase()}`}>
                          {formatLabel(inc.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    No incidents match the selected severity and time filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>
              <LockKeyhole size={16} /> Security alert triage queue
            </h3>
            <p>Acknowledge, contain, or escalate detections into formal incidents</p>
          </div>
          <div className="seg-filter" role="tablist" aria-label="Filter SOC alerts">
            {(['ALL', 'UNACKNOWLEDGED', 'INVESTIGATING', 'CONTAINED'] as const).map((st) => (
              <button
                key={st}
                className={alertFilter === st ? 'active' : ''}
                onClick={() => setAlertFilter(st)}
              >
                {st === 'ALL' ? 'All alerts' : formatLabel(st)}
              </button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ALERT</th>
                <th>DETECTION RULE / SOURCE</th>
                <th>ASSET / SERVICE</th>
                <th>SEVERITY</th>
                <th>STATUS</th>
                <th>DETECTED</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredAlerts.length ? (
                filteredAlerts.map((alert: SocAlert) => (
                  <tr key={alert.id} onClick={() => setSelectedAlertId(alert.id)}>
                    <td>
                      <b className="record-key tabular-nums">{alert.id}</b>
                      <small className="tabular-nums">MTTD {alert.mttdMinutes}m</small>
                    </td>
                    <td>
                      <b className="record-title">{alert.rule}</b>
                      <small>{alert.source}</small>
                    </td>
                    <td>
                      <span>{alert.asset}</span>
                      <small>{alert.service}</small>
                    </td>
                    <td>
                      <span className={`priority ${alert.severity.toLowerCase()}`}>
                        <i />
                        {alert.severity}
                      </span>
                    </td>
                    <td>
                      <span className={`status-pill ${alert.status.toLowerCase()}`}>
                        {formatLabel(alert.status)}
                      </span>
                    </td>
                    <td className="tabular-nums">{formatAge(alert.detectedAt)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        {alert.status === 'UNACKNOWLEDGED' && (
                          <button
                            className="btn-inline"
                            disabled={busyId === alert.id}
                            onClick={() => onAlertAction(alert.id, 'ACKNOWLEDGE')}
                          >
                            Acknowledge
                          </button>
                        )}
                        {alert.status !== 'CONTAINED' && (
                          <button
                            className="btn-inline primary"
                            disabled={busyId === alert.id}
                            onClick={() => onAlertAction(alert.id, 'CONTAIN')}
                          >
                            Contain
                          </button>
                        )}
                        {alert.status !== 'CONTAINED' && (
                          <button
                            className="btn-inline danger"
                            disabled={busyId === alert.id}
                            onClick={() => onAlertAction(alert.id, 'ESCALATE')}
                          >
                            Escalate
                          </button>
                        )}
                        {alert.status === 'CONTAINED' && (
                          <span className="cat-meta-text">Contained</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="empty">
                    No alerts match the selected status filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {securityOps && (
        <div className="admin-grid">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  <Workflow size={16} /> Active SOAR playbooks
                </h3>
                <p>Automated SIEM/EDR containment and ticketing orchestrations</p>
              </div>
              <button type="button" className="text-btn" onClick={() => onNavigate('INTEGRATIONS')}>
                Manage playbooks <ArrowUpRight size={14} />
              </button>
            </div>
            <div className="compact-list">
              {securityOps.automationRules.slice(0, 4).map((rule) => (
                <div className="compact-row static" key={rule.id}>
                  <div className="compact-main">
                    <div className="compact-title-line">
                      <span className="record-key tabular-nums">{rule.id}</span>
                      <b>{rule.trigger}</b>
                    </div>
                    <span className="cat-meta-text tabular-nums">
                      {rule.action} · {rule.executionsCount} runs · Last {rule.lastTriggered}
                    </span>
                  </div>
                  {onRunAutomation && (
                    <button
                      type="button"
                      className="btn-inline"
                      disabled={!rule.enabled || busyId === rule.id}
                      onClick={() => onRunAutomation(rule.id)}
                    >
                      <Play size={12} /> Run
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h3>
                  <CloudCog size={16} /> SIEM, EDR &amp; banking telemetry feeds
                </h3>
                <p>Real-time ingestion health across Core Banking security sensors</p>
              </div>
              <button type="button" className="text-btn" onClick={() => onNavigate('INTEGRATIONS')}>
                All connectors <ArrowUpRight size={14} />
              </button>
            </div>
            <div className="compact-list">
              {securityOps.integrations
                .filter((i) =>
                  ['SIEM', 'Security', 'PAM', 'VULN', 'ITSM', 'Identity'].includes(i.category)
                )
                .slice(0, 4)
                .map((conn) => (
                  <div className="compact-row static" key={conn.id}>
                    <div className="compact-main">
                      <div className="compact-title-line">
                        <span className="record-key tabular-nums">{conn.category}</span>
                        <b>{conn.name}</b>
                      </div>
                      <span className="cat-meta-text">
                        {conn.purpose} · {conn.protocol} · Sync {conn.lastSync}
                      </span>
                    </div>
                    <span
                      className={`status-pill ${
                        conn.status === 'CONNECTED' ? 'completed' : 'pending_approval'
                      }`}
                    >
                      {formatLabel(conn.status)}
                    </span>
                  </div>
                ))}
            </div>
          </section>
        </div>
      )}

      {incidentModal && activeModalIncident && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="soc-incident-modal-title"
          onClick={() => setIncidentModal(null)}
        >
          <div className="modal risk-band-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  {incidentModal.context.severity && (
                    <span
                      className={`inspector-band sev-badge-${incidentModal.context.severity.toLowerCase()}`}
                    >
                      {incidentModal.context.severity}
                    </span>
                  )}
                  <span className="cat-meta-text tabular-nums">
                    {incidentModal.context.subtitle}
                  </span>
                </div>
                <h2 id="soc-incident-modal-title">
                  {incidentModal.context.title} ({modalIncidents.length}{' '}
                  {modalIncidents.length === 1 ? 'incident' : 'incidents'})
                </h2>
                <p>
                  Inspect incident timeline telemetry, affected banking assets, and containment SLA status.
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close incident detail modal"
                onClick={() => setIncidentModal(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="risk-modal-grid">
              <div className="risk-band-list" role="listbox" aria-label="Incidents in selected slot">
                <div className="risk-band-list-head">
                  Matching incidents ({modalIncidents.length})
                </div>
                {modalIncidents.map((inc) => {
                  const selected = inc.id === activeModalIncident.id;
                  return (
                    <button
                      key={inc.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`risk-band-option ${selected ? 'selected' : ''}`}
                      onClick={() =>
                        setIncidentModal((prev) =>
                          prev ? { ...prev, selectedIncidentId: inc.id } : null
                        )
                      }
                    >
                      <div className="risk-band-option-top">
                        <span className="record-key tabular-nums">{inc.recordKey}</span>
                        <span className={`priority ${inc.priority.toLowerCase()}`}>
                          <i />
                          {inc.priority}
                        </span>
                      </div>
                      <b>{inc.title}</b>
                      <div className="risk-band-option-meta tabular-nums">
                        <span>{inc.service || 'Security'}</span>
                        <span>{inc.mttrMinutes ? `${inc.mttrMinutes}m MTTR` : formatAge(inc.createdAt)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="risk-detail-pane">
                <div className="risk-detail-top">
                  <div>
                    <span className="record-key tabular-nums">{activeModalIncident.recordKey}</span>
                    <h3>{activeModalIncident.title}</h3>
                  </div>
                  <span className={`status-pill ${activeModalIncident.status.toLowerCase()}`}>
                    {formatLabel(activeModalIncident.status)}
                  </span>
                </div>

                <p className="risk-detail-desc">
                  {activeModalIncident.description || 'No incident description recorded.'}
                </p>

                <div className="risk-detail-meta-grid">
                  <div>
                    <small>Business service</small>
                    <b>{activeModalIncident.service || 'Security'}</b>
                  </div>
                  <div>
                    <small>Affected asset</small>
                    <b>{activeModalIncident.affectedAsset || '—'}</b>
                  </div>
                  <div>
                    <small>Assigned responder</small>
                    <b>{activeModalIncident.owner || 'SOC Tier 2'}</b>
                  </div>
                  <div>
                    <small>Shift window</small>
                    <b className="tabular-nums">
                      {activeModalIncident.shiftWindow || getIncidentBucketKey(activeModalIncident, 'SHIFT_4H')} UTC ·{' '}
                      {activeModalIncident.dayKey || activeModalIncident.createdAt.slice(0, 10)}
                    </b>
                  </div>
                  <div>
                    <small>MTTD / MTTR</small>
                    <b className="tabular-nums">
                      {activeModalIncident.mttdMinutes ?? 5}m detect ·{' '}
                      {activeModalIncident.mttrMinutes ?? 30}m contain
                    </b>
                  </div>
                  <div>
                    <small>SLA target</small>
                    <b className="tabular-nums">
                      {activeModalIncident.slaTargetMinutes ?? 120}m target
                    </b>
                  </div>
                </div>

                <WorkflowCycleStepper
                  domain="INCIDENT"
                  variant="interactive"
                  itemLabel={activeModalIncident.recordKey}
                  currentStep={inferWorkflowStep('INCIDENT', activeModalIncident.status, activeModalIncident.workflowStep)}
                  busy={busyId === String(activeModalIncident.id)}
                  onAdvanceStep={
                    onAdvanceWorkflow
                      ? (nextStep) => onAdvanceWorkflow('RECORD', activeModalIncident.id, nextStep)
                      : undefined
                  }
                  onStepTo={
                    onAdvanceWorkflow
                      ? (step) => onAdvanceWorkflow('RECORD', activeModalIncident.id, step)
                      : undefined
                  }
                />

                <div className="modal-actions risk-modal-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setIncidentModal(null);
                      onNavigate('INCIDENT');
                    }}
                  >
                    Open Incidents ledger
                  </button>
                  {onUpdateIncidentStatus &&
                    !['RESOLVED', 'CLOSED'].includes(activeModalIncident.status) && (
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={busyId === String(activeModalIncident.id)}
                        onClick={() => onUpdateIncidentStatus(activeModalIncident, 'RESOLVED')}
                      >
                        <CheckCircle2 size={15} /> Mark resolved
                      </button>
                    )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeAlertModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedAlertId(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  <span className="record-key tabular-nums">{activeAlertModal.id}</span>
                  <span className={`status-pill ${activeAlertModal.status.toLowerCase()}`}>
                    {formatLabel(activeAlertModal.status)}
                  </span>
                </div>
                <h2>{activeAlertModal.rule}</h2>
                <p>
                  {activeAlertModal.source} · {activeAlertModal.asset} · {activeAlertModal.service}
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSelectedAlertId(null)}>
                <X size={18} />
              </button>
            </div>
            <WorkflowCycleStepper
              domain="SECURITY_OPS"
              variant="interactive"
              itemLabel={activeAlertModal.id}
              currentStep={inferWorkflowStep('SECURITY_OPS', activeAlertModal.status, activeAlertModal.workflowStep)}
              busy={busyId === activeAlertModal.id}
              onAdvanceStep={
                onAdvanceWorkflow
                  ? (nextStep) => onAdvanceWorkflow('ALERT', activeAlertModal.id, nextStep)
                  : undefined
              }
              onStepTo={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow('ALERT', activeAlertModal.id, step)
                  : undefined
              }
            />
            <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div className="row-actions">
                {activeAlertModal.status === 'UNACKNOWLEDGED' && (
                  <button
                    className="btn-inline"
                    disabled={busyId === activeAlertModal.id}
                    onClick={() => onAlertAction(activeAlertModal.id, 'ACKNOWLEDGE')}
                  >
                    Acknowledge
                  </button>
                )}
                {activeAlertModal.status !== 'CONTAINED' && (
                  <button
                    className="btn-inline primary"
                    disabled={busyId === activeAlertModal.id}
                    onClick={() => onAlertAction(activeAlertModal.id, 'CONTAIN')}
                  >
                    Contain
                  </button>
                )}
                {activeAlertModal.status !== 'CONTAINED' && (
                  <button
                    className="btn-inline danger"
                    disabled={busyId === activeAlertModal.id}
                    onClick={() => onAlertAction(activeAlertModal.id, 'ESCALATE')}
                  >
                    Escalate to Incident
                  </button>
                )}
              </div>
              <button type="button" className="btn-secondary" onClick={() => setSelectedAlertId(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ChangeDashboard({
  data,
  onCabDecision,
  busyId,
  onNavigate,
}: {
  data: DashboardCategoriesData['change'];
  onCabDecision: (id: string, stage: string, decision: 'APPROVE' | 'REJECT') => void;
  busyId: string | null;
  onNavigate: (target: string) => void;
}) {
  const [selectedScope, setSelectedScope] = useState('ALL');
  const [selectedQueueFilter, setSelectedQueueFilter] = useState<string | null>(null);

  const allTrackedChanges = useMemo(() => {
    const map = new Map<string, CabChangeItem>();
    for (const c of [...data.cabQueue, ...data.upcomingChanges, ...data.failedChanges]) {
      map.set(c.id, c);
    }
    return Array.from(map.values());
  }, [data]);

  const filteredQueue = useMemo(() => {
    return data.cabQueue.filter((chg) => {
      if (selectedQueueFilter && chg.priority !== selectedQueueFilter) return false;
      if (selectedScope === 'CORE' && !chg.businessService?.toLowerCase().includes('core')) return false;
      if (selectedScope === 'DIGITAL' && !chg.businessService?.toLowerCase().includes('digital')) return false;
      if (selectedScope === 'PAYMENTS' && !chg.businessService?.toLowerCase().includes('pay')) return false;
      return true;
    });
  }, [data.cabQueue, selectedQueueFilter, selectedScope]);

  const wfSteps = MODULE_WORKFLOWS.CHANGE.steps;
  const backupVerifiedCount = allTrackedChanges.filter((c) => c.backupVerified !== false).length;

  return (
    <div className="cat-stack">
      <TelemetryCommandDeck
        overviewTitle="Change & CAB Overview"
        overviewSubtitle="Controlled RFC velocity & success telemetry"
        overviewSpark={[
          { label: 'W-5', value: 76 },
          { label: 'W-4', value: 81 },
          { label: 'W-3', value: 84 },
          { label: 'W-2', value: 87 },
          { label: 'W-1', value: 89 },
          { label: 'Now', value: data.changeSuccessRate },
        ]}
        overviewSparkColor="#22d3ee"
        overviewMetrics={[
          {
            label: 'CAB Queue',
            value: data.cabPendingCount,
            deltaPct: calcPctDelta(data.cabPendingCount, 4),
            higherIsBetter: false,
          },
          {
            label: 'Scheduled',
            value: data.upcomingCount,
            deltaPct: calcPctDelta(data.upcomingCount, 2),
            higherIsBetter: true,
          },
          {
            label: 'Failed',
            value: data.failedCount,
            deltaPct: calcPctDelta(data.failedCount, 2),
            higherIsBetter: false,
          },
          {
            label: 'Success %',
            value: `${data.changeSuccessRate}%`,
            deltaPct: calcPctDelta(data.changeSuccessRate, 82),
            higherIsBetter: true,
          },
        ]}
        breakdownTitle="RFCs by Priority"
        breakdownSubtitle="CAB & scheduled scope"
        breakdownTotal={allTrackedChanges.length}
        breakdownSlices={[
          { name: 'Critical', value: Math.max(1, allTrackedChanges.filter((c) => c.priority === 'CRITICAL').length), color: '#f43f5e', filterKey: 'CRITICAL' },
          { name: 'High', value: Math.max(1, allTrackedChanges.filter((c) => c.priority === 'HIGH').length), color: '#f97316', filterKey: 'HIGH' },
          { name: 'Medium', value: Math.max(1, allTrackedChanges.filter((c) => c.priority === 'MEDIUM').length), color: '#eab308', filterKey: 'MEDIUM' },
          { name: 'Low', value: Math.max(1, allTrackedChanges.filter((c) => c.priority === 'LOW').length), color: '#10b981', filterKey: 'LOW' },
        ]}
        onSelectBreakdown={(prio) =>
          setSelectedQueueFilter((prev) => (prev === prio ? null : prio || null))
        }
        feedTitle="Live Change Activity Feed"
        feedSubtitle={selectedQueueFilter ? `Filtered: ${selectedQueueFilter}` : 'CAB & window updates'}
        feedItems={allTrackedChanges.slice(0, 5).map((chg, idx) => ({
          id: chg.id,
          severity: (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(chg.priority)
            ? chg.priority
            : 'MEDIUM') as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW',
          title: chg.title,
          subtitle: `${chg.changeKey} · Stage ${chg.nextStage || chg.status}`,
          timestamp: idx === 0 ? '14:32:10' : idx === 1 ? '14:15:44' : idx === 2 ? '13:48:19' : '11:20:05',
          onClick: () => onNavigate('CHANGE'),
        }))}
        hubTitle="Change Blast-Radius & CAB Shield Topology"
        hubSubtitle="Click any banking tier to filter the CAB authorization queue"
        hubScopes={[
          { key: 'ALL', label: 'All Change Scopes' },
          { key: 'CORE', label: 'Core Banking (CBS)' },
          { key: 'PAYMENTS', label: 'Payment Switch' },
          { key: 'DIGITAL', label: 'Digital Channels' },
        ]}
        selectedScope={selectedScope}
        onSelectScope={setSelectedScope}
        hubCenterHeadline={data.failedCount > 0 ? 'ROLLBACK RCA GUARD ACTIVE' : 'CAB GOVERNANCE ARMED'}
        hubCenterSubline={`${data.cabPendingCount} awaiting CAB · ${backupVerifiedCount}/${Math.max(1, allTrackedChanges.length)} backups verified`}
        hubCenterTone={data.failedCount > 0 ? 'warn' : 'nominal'}
        topologyNodes={[
          {
            id: 'chg-cbs',
            label: 'Core Banking (CBS)',
            sub: 'CAB pending',
            x: 132,
            y: 84,
            count: data.cabQueue.filter((c) => c.businessService?.includes('Core')).length,
            status: data.cabQueue.some((c) => c.businessService?.includes('Core')) ? 'warn' : 'nominal',
            scopeKey: 'CORE',
          },
          {
            id: 'chg-pay',
            label: 'Payment Switch',
            sub: 'scheduled',
            x: 320,
            y: 44,
            count: data.upcomingChanges.filter((c) => c.businessService?.includes('Pay')).length,
            status: 'nominal',
            scopeKey: 'PAYMENTS',
          },
          {
            id: 'chg-dig',
            label: 'Digital APIs',
            sub: 'RFCs',
            x: 508,
            y: 84,
            count: allTrackedChanges.filter((c) => c.businessService?.includes('Digital')).length,
            status: data.failedCount > 0 ? 'alert' : 'nominal',
            scopeKey: 'DIGITAL',
          },
          {
            id: 'chg-bak',
            label: 'Rollback Snapshots',
            sub: 'verified',
            x: 122,
            y: 224,
            count: backupVerifiedCount,
            status: 'nominal',
            scopeKey: 'ALL',
          },
          {
            id: 'chg-blk',
            label: 'CBS Freeze Guard',
            sub: 'collision check',
            x: 518,
            y: 224,
            count: data.upcomingCount,
            status: 'nominal',
            scopeKey: 'ALL',
          },
          {
            id: 'chg-cab',
            label: '4-Stage Sign-Off',
            sub: 'awaiting CAB',
            x: 320,
            y: 262,
            count: data.cabPendingCount,
            status: data.cabPendingCount > 2 ? 'warn' : 'nominal',
            scopeKey: 'ALL',
          },
        ]}
        infraCards={[
          {
            id: 'chg-core-card',
            title: 'Core Banking',
            subtitle: 'Change Readiness',
            icon: 'database',
            primaryLabel: 'Success %',
            primaryValue: `${data.changeSuccessRate}%`,
            secondaryLabel: 'Pending CAB',
            secondaryValue: data.cabPendingCount,
            sparkData: [
              { t: '1', v: 82 },
              { t: '2', v: 85 },
              { t: '3', v: 88 },
              { t: '4', v: 90 },
              { t: '5', v: data.changeSuccessRate },
            ],
            onClick: () => setSelectedScope(selectedScope === 'CORE' ? 'ALL' : 'CORE'),
          },
          {
            id: 'chg-win-card',
            title: 'Maintenance',
            subtitle: 'Scheduled Windows',
            icon: 'server',
            primaryLabel: 'Scheduled',
            primaryValue: data.upcomingCount,
            secondaryLabel: 'Rolled Back',
            secondaryValue: data.failedCount,
            sparkData: [
              { t: '1', v: 75 },
              { t: '2', v: 80 },
              { t: '3', v: 86 },
              { t: '4', v: 91 },
              { t: '5', v: 94 },
            ],
            onClick: () => onNavigate('CALENDAR'),
          },
          {
            id: 'chg-sod-card',
            title: 'Maker-Checker',
            subtitle: 'SoD Enforcement',
            icon: 'shield',
            primaryLabel: 'Backed Up',
            primaryValue: backupVerifiedCount,
            secondaryLabel: 'Failed',
            secondaryValue: data.failedCount,
            sparkData: [
              { t: '1', v: 90 },
              { t: '2', v: 92 },
              { t: '3', v: 95 },
              { t: '4', v: 96 },
              { t: '5', v: 98 },
            ],
            onClick: () => onNavigate('CHANGE'),
          },
        ]}
        engineTitle="CAB & Lifecycle Engine"
        engineSubtitle="14-step controlled RFC governance"
        engineProgressLabel="Change Success Rate"
        engineProgressPct={data.changeSuccessRate}
        engineStages={[
          {
            id: 'c1',
            label: wfSteps[3]?.label || 'Impact & Risk Assessment',
            meta: 'Risk score 0–25 gated',
            onClick: () => onNavigate('CHANGE'),
          },
          {
            id: 'c2',
            label: wfSteps[4]?.label || '4-Stage SoD Approvals',
            meta: `${data.cabPendingCount} awaiting decision`,
            active: data.cabPendingCount > 0,
            onClick: () => onNavigate('APPROVALS'),
          },
          {
            id: 'c3',
            label: wfSteps[8]?.label || 'Maintenance Scheduling',
            meta: `${data.upcomingCount} windows booked`,
            onClick: () => onNavigate('CALENDAR'),
          },
          {
            id: 'c4',
            label: wfSteps[11]?.label || 'Post-Implementation PIR',
            meta: `${data.failedCount} in RCA review`,
            onClick: () => onNavigate('CHANGE'),
          },
        ]}
        vectorsTitle="Change Distribution"
        vectorsSubtitle="By domain category"
        vectors={[
          { name: 'Core Banking Patches', pct: 36, valueText: '36%', color: '#22d3ee' },
          { name: 'Security & Firewall', pct: 28, valueText: '28%', color: '#f97316' },
          { name: 'Database / Middleware', pct: 22, valueText: '22%', color: '#eab308' },
          { name: 'Digital API Channels', pct: 14, valueText: '14%', color: '#10b981' },
        ]}
        complianceTitle="Governance Compliance"
        complianceSubtitle="Audit & Blackout Checks"
        complianceRings={[
          { label: 'Success', subLabel: 'No Rollback', pct: data.changeSuccessRate, color: '#10b981', onClick: () => onNavigate('CHANGE') },
          { label: 'Backup', subLabel: 'Verified', pct: 95, color: '#22d3ee', onClick: () => onNavigate('CHANGE') },
          { label: 'SoD Gate', subLabel: 'Enforced', pct: 100, color: '#38bdf8', onClick: () => onNavigate('IDENTITY') },
          { label: 'Blackout', subLabel: '0 Conflicts', pct: 100, color: '#10b981', onClick: () => onNavigate('CALENDAR') },
        ]}
        complianceActionLabel="Open Full 14-Step RFC Workspace"
        onComplianceAction={() => onNavigate('CHANGE')}
      />

      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <ClipboardCheck size={18} />
          </div>
          <div className="insight-label">CAB approvals pending</div>
          <div className="insight-value tabular-nums">{data.cabPendingCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.cabPendingCount, 4)}
            higherIsBetter={false}
            period="vs last cycle"
          />
          <div className="insight-detail">Ready for board decision</div>
        </div>

        <button className="insight-card" onClick={() => onNavigate('CALENDAR')}>
          <div className="insight-icon blue">
            <CalendarClock size={18} />
          </div>
          <div className="insight-label">Upcoming changes</div>
          <div className="insight-value tabular-nums">{data.upcomingCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.upcomingCount, 2)}
            higherIsBetter={true}
            period="vs last cycle"
          />
          <div className="insight-detail">Approved maintenance windows</div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>

        <div className="insight-card static-card">
          <div className="insight-icon red">
            <XCircle size={18} />
          </div>
          <div className="insight-label">Failed implementations</div>
          <div className="insight-value tabular-nums">{data.failedCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.failedCount, 2)}
            higherIsBetter={false}
            period="vs last cycle"
          />
          <div className="insight-detail">Rolled back &amp; under RCA</div>
        </div>

        <button className="insight-card" onClick={() => onNavigate('CHANGE')}>
          <div className="insight-icon green">
            <CheckCircle2 size={18} />
          </div>
          <div className="insight-label">Change success rate</div>
          <div className="insight-value tabular-nums">{data.changeSuccessRate}%</div>
          <TrendIndicator
            changePct={calcPctDelta(data.changeSuccessRate, 82)}
            higherIsBetter={true}
            period="vs last cycle"
          />
          <div className="insight-detail">Completed without rollback</div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>
      </div>

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>
              <GitPullRequest size={16} /> CAB approval queue
            </h3>
            <p>
              Segregation-of-duties enforced · Security, Business, and Technical sign-offs precede final CAB authorization
            </p>
          </div>
          <button className="text-btn" onClick={() => onNavigate('CHANGE')}>
            All change records <ArrowUpRight size={14} />
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>CHANGE KEY</th>
                <th>TITLE &amp; SERVICE</th>
                <th>CLASS / RISK</th>
                <th>STAGE GATE</th>
                <th>BACKUP</th>
                <th>CAB DECISION</th>
              </tr>
            </thead>
            <tbody>
              {filteredQueue.length ? (
                filteredQueue.map((chg: CabChangeItem) => {
                  const stage = chg.nextStage || 'CAB';
                  return (
                    <tr key={chg.id}>
                      <td>
                        <b className="record-key tabular-nums">{chg.changeKey}</b>
                        <small>{chg.requester}</small>
                      </td>
                      <td>
                        <b className="record-title">{chg.title}</b>
                        <small>
                          {chg.businessService || 'Core Banking'} · {chg.affectedSystem || 'Production'}
                        </small>
                      </td>
                      <td>
                        <span>{chg.changeType.replaceAll('_', ' ')}</span>
                        <small className="tabular-nums">
                          Risk {chg.riskScore ?? '—'}/25 · {chg.priority}
                        </small>
                      </td>
                      <td>
                        <span className="status-pill pending_approval">Awaiting {stage}</span>
                        <small className="tabular-nums">
                          {(chg.approvals || []).length}/4 stages signed
                        </small>
                      </td>
                      <td>
                        <span className={chg.backupVerified ? 'verified-text' : 'warn-text'}>
                          {chg.backupVerified ? 'Verified' : 'Pending'}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="btn-inline primary"
                            disabled={busyId === chg.id}
                            onClick={() => onCabDecision(chg.id, stage, 'APPROVE')}
                          >
                            Approve {stage}
                          </button>
                          <button
                            className="btn-inline danger"
                            disabled={busyId === chg.id}
                            onClick={() => onCabDecision(chg.id, stage, 'REJECT')}
                          >
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    All pending CAB requests have been decided.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <CalendarClock size={16} /> Upcoming scheduled changes
              </h3>
              <p>Approved maintenance windows queued for execution</p>
            </div>
            <span className="cat-meta-text tabular-nums">{data.upcomingChanges.length} scheduled</span>
          </div>
          <div className="compact-list">
            {data.upcomingChanges.length ? (
              data.upcomingChanges.map((chg) => (
                <div className="compact-row static" key={chg.id}>
                  <div className="compact-main">
                    <div className="compact-title-line">
                      <span className="record-key tabular-nums">{chg.changeKey}</span>
                      <b>{chg.title}</b>
                    </div>
                    <span className="cat-meta-text tabular-nums">
                      {formatShortWindow(chg.plannedStart, chg.plannedEnd)} · {chg.businessService} · Implementer:{' '}
                      {chg.implementer || 'Assigned team'}
                    </span>
                  </div>
                  <span className={`status-pill ${chg.status.toLowerCase()}`}>
                    {formatLabel(chg.status)}
                  </span>
                </div>
              ))
            ) : (
              <div className="empty-insight">No upcoming maintenance windows scheduled.</div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <XCircle size={16} /> Failed implementations &amp; rollbacks
              </h3>
              <p>Changes requiring root-cause analysis and test-harness updates</p>
            </div>
            <span className="cat-meta-text tabular-nums">{data.failedChanges.length} failed</span>
          </div>
          <div className="compact-list">
            {data.failedChanges.length ? (
              data.failedChanges.map((chg) => (
                <div className="failed-item" key={chg.id}>
                  <div className="failed-top">
                    <div>
                      <span className="record-key tabular-nums">{chg.changeKey}</span>
                      <b>{chg.title}</b>
                    </div>
                    <span className="status-pill open">Failed / Rolled back</span>
                  </div>
                  <p className="failed-detail">{chg.implementationResult}</p>
                  {chg.postReview && (
                    <span className="cat-meta-text">Post-review: {chg.postReview}</span>
                  )}
                </div>
              ))
            ) : (
              <div className="empty-insight">
                <CheckCircle2 size={18} /> No failed implementations in this period.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export function RiskDashboard({
  data,
  onUpdateTreatment,
  onAdvanceWorkflow,
  onCreateRisk,
  busyId,
}: {
  data: DashboardCategoriesData['risk'];
  onUpdateTreatment: (id: number, progress: number) => void;
  onAdvanceWorkflow?: (id: number, stepIndex: number) => Promise<void>;
  onCreateRisk?: () => void;
  busyId: string | null;
}) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'OVERDUE' | 'ACTIVE' | 'ALL'>('ACTIVE');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [exposureMode, setExposureMode] = useState<ExposureMode>('INHERENT');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [heatmapSelection, setHeatmapSelection] = useState<HeatmapSelection>(null);
  const [cellModal, setCellModal] = useState<{
    context: HeatmapCellContext;
    selectedRiskId: number;
  } | null>(null);

  const stepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const r of data.risks) {
      const s = inferWorkflowStep('RISK', r.status, r.workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [data.risks]);

  const categoryDistribution = useMemo(() => {
    const activeRisks = data.risks.filter(
      (r) => !['CLOSED', 'RESOLVED', 'REJECTED'].includes(r.status)
    );
    const total = Math.max(1, activeRisks.length);
    const grouped = new Map<
      string,
      {
        category: string;
        color: string;
        total: number;
        bands: Record<RiskBand, number>;
        avgScore: number;
        scoreSum: number;
      }
    >();

    for (const r of activeRisks) {
      const category = getRiskCategory(r);
      const coords = getRiskCoordinates(r, exposureMode);
      const entry = grouped.get(category) ?? {
        category,
        color: getRiskCategoryColor(category),
        total: 0,
        bands: { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 },
        avgScore: 0,
        scoreSum: 0,
      };
      entry.total += 1;
      entry.bands[coords.band] += 1;
      entry.scoreSum += coords.score;
      entry.avgScore = Math.round((entry.scoreSum / entry.total) * 10) / 10;
      grouped.set(category, entry);
    }

    return Array.from(grouped.values())
      .map((item) => ({
        ...item,
        sharePct: Math.round((item.total / total) * 100),
      }))
      .sort(
        (a, b) =>
          b.bands.CRITICAL - a.bands.CRITICAL ||
          b.total - a.total ||
          b.avgScore - a.avgScore ||
          a.category.localeCompare(b.category)
      );
  }, [data.risks, exposureMode]);

  const modalBandRisks = useMemo(() => {
    if (!cellModal) return [];
    const byId = new Map(data.risks.map((r) => [r.id, r]));
    return cellModal.context.risks.map((orig) => byId.get(orig.id) ?? orig);
  }, [cellModal, data.risks]);

  const activeModalRisk = useMemo(() => {
    if (!cellModal || !modalBandRisks.length) return null;
    return modalBandRisks.find((r) => r.id === cellModal.selectedRiskId) ?? modalBandRisks[0];
  }, [cellModal, modalBandRisks]);

  const visibleRisks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.risks.filter((r) => {
      if (selectedStep !== null && inferWorkflowStep('RISK', r.status, r.workflowStep) !== selectedStep) {
        return false;
      }
      if (selectedCategory && getRiskCategory(r) !== selectedCategory) {
        return false;
      }
      if (q) {
        const match = `${r.recordKey} ${r.title} ${r.service || ''} ${r.owner || ''} ${r.affectedAsset || ''}`
          .toLowerCase()
          .includes(q);
        if (!match) return false;
      }
      if (heatmapSelection) {
        if (['CLOSED', 'RESOLVED', 'REJECTED'].includes(r.status)) return false;
        const coords = getRiskCoordinates(r, heatmapSelection.mode);
        if (heatmapSelection.kind === 'CELL') {
          return (
            coords.frequency === heatmapSelection.frequency &&
            coords.impact === heatmapSelection.impact
          );
        }
        return coords.band === heatmapSelection.band;
      }
      if (filterMode === 'OVERDUE') return Boolean(r.isOverdue);
      if (filterMode === 'ACTIVE') return !['CLOSED', 'RESOLVED', 'REJECTED'].includes(r.status);
      return true;
    });
  }, [data.risks, filterMode, heatmapSelection, search, selectedCategory, selectedStep]);

  return (
    <div className="cat-stack">
      <WorkflowCycleStepper
        domain="RISK"
        variant="board"
        stepCounts={stepCounts}
        selectedFilterStep={selectedStep}
        onSelectStep={setSelectedStep}
      />
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <ShieldAlert size={18} />
          </div>
          <div className="insight-label">Active enterprise risks</div>
          <div className="insight-value tabular-nums">{data.totalActiveRisks}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.totalActiveRisks, 9)}
            higherIsBetter={false}
            period="vs last month"
          />
          <div className="insight-detail">Across {categoryDistribution.length} risk categories</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon red">
            <AlertOctagon size={18} />
          </div>
          <div className="insight-label">Critical / high exposure</div>
          <div className="insight-value tabular-nums">{data.criticalHighCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.criticalHighCount, 7)}
            higherIsBetter={false}
            period="vs last month"
          />
          <div className="insight-detail">Priority remediation required</div>
        </div>

        <button
          className="insight-card"
          onClick={() => {
            setHeatmapSelection(null);
            setSelectedCategory(null);
            setFilterMode('OVERDUE');
          }}
        >
          <div className="insight-icon amber">
            <Clock3 size={18} />
          </div>
          <div className="insight-label">Overdue risks</div>
          <div className="insight-value tabular-nums">{data.overdueCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.overdueCount, 4)}
            higherIsBetter={false}
            period="vs last month"
          />
          <div className="insight-detail">Past target treatment deadline</div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>

        <div className="insight-card static-card">
          <div className="insight-icon green">
            <TrendingUp size={18} />
          </div>
          <div className="insight-label">Avg. treatment progress</div>
          <div className="insight-value tabular-nums">{data.avgTreatmentProgress}%</div>
          <TrendIndicator
            changePct={calcPctDelta(data.avgTreatmentProgress, 52)}
            higherIsBetter={true}
            period="vs last month"
          />
          <div className="insight-detail">Milestones completed</div>
        </div>
      </div>

      <div className="admin-grid">
        <RiskImpactHeatmap
          risks={data.risks}
          selection={heatmapSelection}
          onSelect={setHeatmapSelection}
          mode={exposureMode}
          onModeChange={setExposureMode}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          onOpenCellModal={(ctx, focusedRisk) =>
            setCellModal({
              context: ctx,
              selectedRiskId: focusedRisk?.id ?? ctx.risks[0]?.id,
            })
          }
        />

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <ClipboardCheck size={16} /> Categorized risk distribution &amp; treatment
              </h3>
              <p>
                {exposureMode === 'INHERENT' ? 'Inherent' : 'Residual'} severity breakdown by banking domain · click a category to filter
              </p>
            </div>
            {selectedCategory && (
              <button
                type="button"
                className="btn-inline"
                onClick={() => setSelectedCategory(null)}
              >
                <X size={12} /> All categories
              </button>
            )}
          </div>

          <div className="risk-cat-dist-list">
            {categoryDistribution.map((cat) => {
              const active = selectedCategory === cat.category;
              return (
                <button
                  key={cat.category}
                  type="button"
                  aria-pressed={active}
                  className={`risk-cat-row ${active ? 'selected' : ''}`}
                  onClick={() => setSelectedCategory(active ? null : cat.category)}
                >
                  <div className="risk-cat-row-top">
                    <div className="risk-cat-name">
                      <i style={{ background: cat.color }} />
                      <b>{cat.category}</b>
                    </div>
                    <div className="risk-cat-metrics tabular-nums">
                      <span>Avg {cat.avgScore}/25</span>
                      <strong>
                        {cat.total} ({cat.sharePct}%)
                      </strong>
                    </div>
                  </div>
                  <div className="risk-cat-stacked-bar" aria-hidden="true">
                    {cat.bands.CRITICAL > 0 && (
                      <span
                        className="seg-crit"
                        style={{ width: `${(cat.bands.CRITICAL / cat.total) * 100}%` }}
                      />
                    )}
                    {cat.bands.HIGH > 0 && (
                      <span
                        className="seg-high"
                        style={{ width: `${(cat.bands.HIGH / cat.total) * 100}%` }}
                      />
                    )}
                    {cat.bands.MEDIUM > 0 && (
                      <span
                        className="seg-med"
                        style={{ width: `${(cat.bands.MEDIUM / cat.total) * 100}%` }}
                      />
                    )}
                    {cat.bands.LOW > 0 && (
                      <span
                        className="seg-low"
                        style={{ width: `${(cat.bands.LOW / cat.total) * 100}%` }}
                      />
                    )}
                  </div>
                  <div className="risk-cat-band-counts tabular-nums">
                    {cat.bands.CRITICAL > 0 && <em className="t-crit">{cat.bands.CRITICAL} Crit</em>}
                    {cat.bands.HIGH > 0 && <em className="t-high">{cat.bands.HIGH} High</em>}
                    {cat.bands.MEDIUM > 0 && <em className="t-med">{cat.bands.MEDIUM} Med</em>}
                    {cat.bands.LOW > 0 && <em className="t-low">{cat.bands.LOW} Low</em>}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="overdue-callout-list">
            <div className="overdue-subhead">Treatment strategy progress</div>
            <div className="risk-strategy-compact">
              {data.treatmentByStrategy.map((item) => (
                <div className="framework-row" key={item.strategy}>
                  <div className="framework-top">
                    <div>
                      <b>{formatLabel(item.strategy)}</b>
                      <span className="cat-meta-text tabular-nums">{item.count} assigned risks</span>
                    </div>
                    <div className="framework-score tabular-nums">
                      <strong>{item.progressPct}%</strong>
                    </div>
                  </div>
                  <div className="progress-track">
                    <span
                      className={item.progressPct >= 75 ? 'bar-green' : 'bar-blue'}
                      style={{ width: `${Math.max(4, item.progressPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="overdue-subhead" style={{ marginTop: 12 }}>Overdue remediation alerts</div>
            {data.overdueRisks.length ? (
              data.overdueRisks.map((r) => (
                <div className="overdue-item" key={r.id}>
                  <div>
                    <span className="record-key tabular-nums">{r.recordKey}</span>
                    <b>{r.title}</b>
                  </div>
                  <span className="overdue-days tabular-nums">{r.daysOverdue}d overdue</span>
                </div>
              ))
            ) : (
              <div className="cat-meta-text">All risk treatments are within target dates.</div>
            )}
          </div>
        </section>
      </div>

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>
              <ShieldAlert size={16} /> Risk register &amp; treatment tracker
            </h3>
            <p>
              {selectedCategory ? `Category: ${selectedCategory} · ` : ''}
              {heatmapSelection?.kind === 'CELL'
                ? `Filtered to ${heatmapSelection.mode.toLowerCase()} exposure · Probability P${heatmapSelection.frequency} × Impact I${heatmapSelection.impact}`
                : heatmapSelection?.kind === 'BAND'
                ? `Filtered to ${heatmapSelection.mode.toLowerCase()} ${heatmapSelection.band.toLowerCase()} exposure band`
                : 'Track remediation milestones, overdue status, and residual exposure'}
            </p>
          </div>
          <div className="heatmap-head-controls">
            <div className="seg-filter" role="tablist" aria-label="Filter risks">
              {(['ACTIVE', 'OVERDUE', 'ALL'] as const).map((mode) => (
                <button
                  key={mode}
                  className={!heatmapSelection && filterMode === mode ? 'active' : ''}
                  onClick={() => {
                    setHeatmapSelection(null);
                    setFilterMode(mode);
                  }}
                >
                  {mode === 'ACTIVE'
                    ? 'Active risks'
                    : mode === 'OVERDUE'
                    ? `Overdue (${data.overdueCount})`
                    : 'All risks'}
                </button>
              ))}
            </div>
            {onCreateRisk && (
              <button type="button" className="btn-primary" onClick={onCreateRisk}>
                <Plus size={15} /> Log risk
              </button>
            )}
          </div>
        </div>
        <div className="table-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search risk ID, control domain, asset or owner..."
            />
          </div>
          <span className="cat-meta-text tabular-nums">
            Showing {visibleRisks.length} of {data.risks.length} risks
          </span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>RISK KEY</th>
                <th>RISK DESCRIPTION &amp; CATEGORY</th>
                <th>EXPOSURE (P&times;I)</th>
                <th>DUE / SLA</th>
                <th>TREATMENT PROGRESS</th>
                <th>UPDATE</th>
              </tr>
            </thead>
            <tbody>
              {visibleRisks.length ? (
                visibleRisks.map((risk: WorkRecord) => {
                  const pct = risk.treatmentProgress ?? 40;
                  const score = (risk.likelihood ?? 3) * (risk.impact ?? 3);
                  const category = getRiskCategory(risk);
                  const categoryColor = getRiskCategoryColor(category);
                  return (
                    <tr
                      key={risk.id}
                      onClick={() => {
                        const coords = getRiskCoordinates(risk, exposureMode);
                        const bandRisks = data.risks.filter((item) => {
                          if (['CLOSED', 'RESOLVED', 'REJECTED'].includes(item.status)) return false;
                          const c = getRiskCoordinates(item, exposureMode);
                          return c.frequency === coords.frequency && c.impact === coords.impact;
                        });
                        setCellModal({
                          context: {
                            frequency: coords.frequency,
                            impact: coords.impact,
                            freqLabel: `Level ${coords.frequency}`,
                            impactLabel: `Level ${coords.impact}`,
                            score: coords.score,
                            band: coords.band,
                            mode: exposureMode,
                            risks: bandRisks.length ? bandRisks : [risk],
                          },
                          selectedRiskId: risk.id,
                        });
                      }}
                    >
                      <td>
                        <b className="record-key tabular-nums">{risk.recordKey}</b>
                        <small>{risk.owner || 'Risk Owner'}</small>
                      </td>
                      <td>
                        <b className="record-title">{risk.title}</b>
                        <small>
                          <span className="risk-table-cat-dot" style={{ background: categoryColor }} />
                          {category} · {formatLabel(risk.treatmentStrategy || 'MITIGATE')}
                        </small>
                      </td>
                      <td>
                        <span className={`priority ${risk.priority.toLowerCase()}`}>
                          <i />
                          {risk.priority}
                        </span>
                        <small className="tabular-nums">
                          Score {score}/25 (P{risk.likelihood ?? 3}&times;I{risk.impact ?? 3})
                        </small>
                      </td>
                      <td>
                        {risk.isOverdue ? (
                          <span className="overdue-days tabular-nums">
                            {risk.daysOverdue}d overdue
                          </span>
                        ) : (
                          <span className="tabular-nums">
                            {risk.dueDate ? new Date(risk.dueDate).toLocaleDateString() : '—'}
                          </span>
                        )}
                        <small>{formatLabel(risk.status)}</small>
                      </td>
                      <td>
                        <div className="inline-progress">
                          <div className="progress-track">
                            <span
                              className={pct >= 100 ? 'bar-green' : pct >= 60 ? 'bar-blue' : 'bar-amber'}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <b className="tabular-nums">{pct}%</b>
                        </div>
                      </td>
                      <td>
                        <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                          {pct < 100 ? (
                            <>
                              <button
                                className="btn-inline"
                                disabled={busyId === String(risk.id)}
                                onClick={() => onUpdateTreatment(risk.id, Math.min(100, pct + 15))}
                              >
                                +15%
                              </button>
                              <button
                                className="btn-inline primary"
                                disabled={busyId === String(risk.id)}
                                onClick={() => onUpdateTreatment(risk.id, 100)}
                              >
                                Complete
                              </button>
                            </>
                          ) : (
                            <span className="verified-text">Mitigated</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    No risks match the selected filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {cellModal && activeModalRisk && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="risk-band-modal-title"
          onClick={() => setCellModal(null)}
        >
          <div className="modal risk-band-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  <span className={`inspector-band band-${cellModal.context.band.toLowerCase()}`}>
                    {cellModal.context.band}
                  </span>
                  <span className="cat-meta-text tabular-nums">
                    P{cellModal.context.frequency} ({cellModal.context.freqLabel}) &times; I
                    {cellModal.context.impact} ({cellModal.context.impactLabel}) · Score{' '}
                    {cellModal.context.score}/25 · {cellModal.context.mode.toLowerCase()}
                  </span>
                </div>
                <h2 id="risk-band-modal-title">
                  Probability-impact band details ({modalBandRisks.length}{' '}
                  {modalBandRisks.length === 1 ? 'risk' : 'risks'})
                </h2>
                <p>
                  Select any risk in this probability-impact band to inspect exposure metadata and update treatment progress.
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close risk detail modal"
                onClick={() => setCellModal(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="risk-modal-grid">
              <div className="risk-band-list" role="listbox" aria-label="Risks in frequency-impact band">
                <div className="risk-band-list-head">
                  Risks in band ({modalBandRisks.length})
                </div>
                {modalBandRisks.map((r) => {
                  const selected = r.id === activeModalRisk.id;
                  const pct = r.treatmentProgress ?? 40;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`risk-band-option ${selected ? 'selected' : ''}`}
                      onClick={() =>
                        setCellModal((prev) =>
                          prev ? { ...prev, selectedRiskId: r.id } : null
                        )
                      }
                    >
                      <div className="risk-band-option-top">
                        <span className="record-key tabular-nums">{r.recordKey}</span>
                        <span className={`priority ${r.priority.toLowerCase()}`}>
                          <i />
                          {r.priority}
                        </span>
                      </div>
                      <b>{r.title}</b>
                      <div className="risk-band-option-meta tabular-nums">
                        <span>{r.owner || 'Risk Owner'}</span>
                        <span>{pct}% treated</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="risk-detail-pane">
                <div className="risk-detail-top">
                  <div>
                    <span className="record-key tabular-nums">{activeModalRisk.recordKey}</span>
                    <h3>{activeModalRisk.title}</h3>
                  </div>
                  <span className={`status-pill ${activeModalRisk.status.toLowerCase()}`}>
                    {formatLabel(activeModalRisk.status)}
                  </span>
                </div>

                <p className="risk-detail-desc">
                  {activeModalRisk.description || 'No detailed risk description recorded.'}
                </p>

                <div className="risk-detail-meta-grid">
                  <div>
                    <small>Business service</small>
                    <b>{activeModalRisk.service || 'Enterprise'}</b>
                  </div>
                  <div>
                    <small>Affected asset</small>
                    <b>{activeModalRisk.affectedAsset || '—'}</b>
                  </div>
                  <div>
                    <small>Risk owner</small>
                    <b>{activeModalRisk.owner || 'Unassigned'}</b>
                  </div>
                  <div>
                    <small>Treatment strategy</small>
                    <b>{formatLabel(activeModalRisk.treatmentStrategy || 'MITIGATE')}</b>
                  </div>
                  <div>
                    <small>Inherent score (P&times;I)</small>
                    <b className="tabular-nums">
                      {(activeModalRisk.likelihood ?? 3) * (activeModalRisk.impact ?? 3)}/25 (P
                      {activeModalRisk.likelihood ?? 3}&times;I{activeModalRisk.impact ?? 3})
                    </b>
                  </div>
                  <div>
                    <small>Target deadline</small>
                    <b className={activeModalRisk.isOverdue ? 'overdue-days tabular-nums' : 'tabular-nums'}>
                      {activeModalRisk.isOverdue
                        ? `${activeModalRisk.daysOverdue}d overdue`
                        : activeModalRisk.dueDate
                        ? new Date(activeModalRisk.dueDate).toLocaleDateString()
                        : '—'}
                    </b>
                  </div>
                </div>

                <div className="risk-detail-treatment">
                  <div className="framework-top">
                    <b>Treatment progress</b>
                    <strong className="tabular-nums">
                      {activeModalRisk.treatmentProgress ?? 40}%
                    </strong>
                  </div>
                  <div className="progress-track">
                    <span
                      className={
                        (activeModalRisk.treatmentProgress ?? 40) >= 100
                          ? 'bar-green'
                          : (activeModalRisk.treatmentProgress ?? 40) >= 60
                          ? 'bar-blue'
                          : 'bar-amber'
                      }
                      style={{ width: `${activeModalRisk.treatmentProgress ?? 40}%` }}
                    />
                  </div>
                </div>

                <WorkflowCycleStepper
                  domain="RISK"
                  variant="interactive"
                  itemLabel={activeModalRisk.recordKey}
                  currentStep={inferWorkflowStep('RISK', activeModalRisk.status, activeModalRisk.workflowStep)}
                  busy={busyId === String(activeModalRisk.id)}
                  onAdvanceStep={
                    onAdvanceWorkflow
                      ? (nextStep) => onAdvanceWorkflow(activeModalRisk.id, nextStep)
                      : undefined
                  }
                  onStepTo={
                    onAdvanceWorkflow
                      ? (step) => onAdvanceWorkflow(activeModalRisk.id, step)
                      : undefined
                  }
                />

                <div className="modal-actions risk-modal-actions">
                  {(activeModalRisk.treatmentProgress ?? 40) < 100 ? (
                    <>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busyId === String(activeModalRisk.id)}
                        onClick={() =>
                          onUpdateTreatment(
                            activeModalRisk.id,
                            Math.min(100, (activeModalRisk.treatmentProgress ?? 40) + 15)
                          )
                        }
                      >
                        Record +15% progress
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={busyId === String(activeModalRisk.id)}
                        onClick={() => onUpdateTreatment(activeModalRisk.id, 100)}
                      >
                        <CheckCircle2 size={15} /> Mark mitigated
                      </button>
                    </>
                  ) : (
                    <span className="verified-text">Risk treatment completed (100%)</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
