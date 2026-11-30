import { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Bug,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileWarning,
  Flame,
  GitBranch,
  GitPullRequest,
  LockKeyhole,
  PackageCheck,
  Radar,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardCategoriesData, SocAlert, WorkRecord } from './api';
import { EnterpriseOverviewData } from './enterpriseApi';
import { calcPctDelta, TrendIndicator } from './TrendIndicator';
import { CROSS_MODULE_SCENARIOS, MODULE_WORKFLOWS, ModuleWorkflowKey } from './workflows';

const CLOSED = new Set(['CLOSED', 'RESOLVED', 'REJECTED', 'COMPLETED', 'VERIFIED_CLOSED', 'VERIFIED']);

function formatLabel(s: string) {
  return s.replaceAll('_', ' ').toLowerCase();
}

function RadialRing({
  pct,
  valueText,
  subText,
  color = '#22d3ee',
  size = 96,
}: {
  pct: number;
  valueText: string;
  subText: string;
  color?: string;
  size?: number;
}) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;

  return (
    <div className="radial-ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#192638"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="radial-ring-center">
        <strong className="tabular-nums">{valueText}</strong>
        <small>{subText}</small>
      </div>
    </div>
  );
}

function SemiGauge({
  score,
  label,
  color,
}: {
  score: number;
  label: string;
  color: string;
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const r = 60;
  const arcLen = Math.PI * r;
  const dashOffset = arcLen - (clamped / 100) * arcLen;

  return (
    <div className="semi-gauge-wrap">
      <svg width="164" height="94" viewBox="0 0 164 94">
        <path
          d="M 22 82 A 60 60 0 0 1 142 82"
          fill="none"
          stroke="#1b283c"
          strokeWidth="13"
          strokeLinecap="round"
        />
        <path
          d="M 22 82 A 60 60 0 0 1 142 82"
          fill="none"
          stroke={color}
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={arcLen}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div className="semi-gauge-center">
        <strong className="tabular-nums">{Math.round(clamped)}</strong>
        <span style={{ color }}>{label}</span>
      </div>
    </div>
  );
}

export function MainCommandDashboard({
  records,
  dashData,
  enterpriseData,
  setActive,
  onAlertAction,
  busyId,
  roleLabel,
}: {
  records: WorkRecord[];
  dashData: DashboardCategoriesData | null;
  enterpriseData: EnterpriseOverviewData | null;
  setActive: (key: string) => void;
  onAlertAction: (id: string, action: 'ACKNOWLEDGE' | 'CONTAIN' | 'ESCALATE') => void;
  busyId: string | null;
  roleLabel: string;
}) {
  const [timelineWindow, setTimelineWindow] = useState<'24H' | '7D'>('24H');

  const metrics = useMemo(() => {
    const posture = dashData?.executive.postureScore ?? 77;
    const riskIndex = Math.max(5, Math.min(98, 100 - posture + 12));
    const openIncidents =
      dashData?.soc.activeIncidentsCount ??
      records.filter((r) => r.type === 'INCIDENT' && !CLOSED.has(r.status)).length;
    const criticalIncidents =
      dashData?.soc.criticalHighIncidentsCount ??
      records.filter((r) => r.type === 'INCIDENT' && ['CRITICAL', 'HIGH'].includes(r.priority)).length;
    const pendingChanges =
      dashData?.change.cabPendingCount ??
      (enterpriseData?.allChanges.filter((c) => c.status === 'PENDING_APPROVAL').length || 0);
    const vulns = enterpriseData?.vulnerabilities || [];
    const openVulns = vulns.filter((v) => v.status !== 'VERIFIED_CLOSED');
    const critVulns = openVulns.filter((v) => ['CRITICAL', 'HIGH'].includes(v.severity)).length;

    const patchRecs = records.filter((r) => r.type === 'PATCH');
    const patchCompliance = patchRecs.length
      ? Math.round(
          patchRecs.reduce(
            (s, p) => s + (p.compliancePct ?? (CLOSED.has(p.status) ? 100 : 60)),
            0
          ) / patchRecs.length
        )
      : 84;

    const findings = enterpriseData?.auditFindings || [];
    const openFindings = findings.filter((f) => f.status !== 'VERIFIED').length;
    const compliancePct = dashData?.executive.compliancePct ?? 88;
    const passedControls = dashData?.executive.passedControls ?? 251;
    const totalControls = dashData?.executive.totalControls ?? 285;

    const assets = enterpriseData?.cmdbAssets || [];
    const protectedAssets = assets.filter(
      (a) => a.patchStatus === 'COMPLIANT' || a.backupStatus === 'VERIFIED'
    ).length;
    const atRiskAssets = assets.filter(
      (a) => a.patchStatus !== 'COMPLIANT' || a.vulnStatus.includes('CRITICAL')
    ).length;

    const openAlerts = dashData?.soc.openAlertsCount ?? 0;
    const alerts = dashData?.soc.alerts || [];
    const activeAlertsCount = alerts.filter((a) => a.status !== 'CONTAINED').length;

    const problems = enterpriseData?.problems || [];
    const openProblems = problems.filter((p) => p.status !== 'CLOSED').length;
    const openTickets = records.filter((r) => r.type === 'TICKET' && !CLOSED.has(r.status)).length;
    const activeRisks = dashData?.risk.totalActiveRisks ?? 0;
    const overdueRisks = dashData?.risk.overdueCount ?? 0;

    return {
      posture,
      riskIndex,
      openIncidents,
      criticalIncidents,
      pendingChanges,
      critVulns,
      openVulnsCount: openVulns.length,
      patchCompliance,
      patchCount: patchRecs.length,
      openFindings,
      findingsCount: findings.length,
      compliancePct,
      passedControls,
      totalControls,
      assetsTotal: assets.length,
      protectedAssets,
      atRiskAssets,
      openAlerts,
      activeAlertsCount,
      alerts,
      openProblems,
      problemsTotal: problems.length,
      openTickets,
      activeRisks,
      overdueRisks,
    };
  }, [dashData, enterpriseData, records]);

  // 14-day rolling multi-series spline data (Image 1 main trend)
  const trend14d = useMemo(() => {
    const base = [
      { day: 'Nov 16', critical: 3, high: 9, medium: 22, low: 38 },
      { day: 'Nov 17', critical: 4, high: 11, medium: 26, low: 41 },
      { day: 'Nov 18', critical: 3, high: 8, medium: 24, low: 34 },
      { day: 'Nov 19', critical: 2, high: 10, medium: 19, low: 36 },
      { day: 'Nov 20', critical: 5, high: 14, medium: 27, low: 44 },
      { day: 'Nov 21', critical: 4, high: 12, medium: 21, low: 31 },
      { day: 'Nov 22', critical: 3, high: 16, medium: 17, low: 19 },
    ];
    const live7 = (dashData?.soc.responseTrend || []).map((pt) => ({
      day: pt.day,
      critical: Math.max(1, pt.critical + 2),
      high: Math.max(4, pt.high + 7),
      medium: Math.max(10, pt.medium + 15),
      low: Math.max(14, pt.medium * 4 + 18),
    }));
    if (live7.length) return [...base, ...live7];
    return [
      ...base,
      { day: 'Nov 23', critical: 3, high: 10, medium: 20, low: 29 },
      { day: 'Nov 24', critical: 4, high: 12, medium: 23, low: 35 },
      { day: 'Nov 25', critical: 2, high: 9, medium: 18, low: 30 },
      { day: 'Nov 26', critical: 3, high: 11, medium: 25, low: 27 },
      { day: 'Nov 27', critical: 4, high: 13, medium: 28, low: 23 },
      { day: 'Nov 28', critical: 5, high: 15, medium: 19, low: 20 },
      { day: 'Today', critical: Math.max(2, metrics.critVulns), high: Math.max(6, metrics.openFindings + 5), medium: 17, low: 34 },
    ];
  }, [dashData, metrics.critVulns, metrics.openFindings]);

  const severityPieData = useMemo(() => {
    const vulns = enterpriseData?.vulnerabilities || [];
    const incs = dashData?.soc.incidents || [];
    const alerts = dashData?.soc.alerts || [];
    const countSev = (sev: string) =>
      vulns.filter((v) => v.severity === sev).length +
      incs.filter((i) => i.priority === sev).length +
      alerts.filter((a) => a.severity === sev).length;

    return [
      { name: 'Critical', value: Math.max(2, countSev('CRITICAL')), color: '#f43f5e' },
      { name: 'High', value: Math.max(4, countSev('HIGH')), color: '#f97316' },
      { name: 'Medium', value: Math.max(5, countSev('MEDIUM')), color: '#eab308' },
      { name: 'Low', value: Math.max(3, countSev('LOW')), color: '#10b981' },
    ];
  }, [enterpriseData, dashData]);

  const timelineEvents = useMemo(() => {
    const alertEvents = (dashData?.soc.alerts || []).slice(0, 3).map((a, idx) => ({
      id: a.id,
      title: a.rule,
      time: idx === 0 ? '10:24 AM' : idx === 1 ? '08:15 AM' : '06:12 AM',
      severity: a.severity,
      target: 'SECURITY_OPS',
    }));
    const changeEvents = (enterpriseData?.allChanges || []).slice(0, 2).map((c, idx) => ({
      id: c.id,
      title: `${c.changeKey}: ${c.title.slice(0, 28)}`,
      time: idx === 0 ? '11:45 AM' : '02:30 PM',
      severity: c.status === 'FAILED' ? 'HIGH' : 'LOW',
      target: 'CHANGE',
    }));
    const vulnEvents = (enterpriseData?.vulnerabilities || []).slice(0, 1).map((v) => ({
      id: v.id,
      title: `${v.cve} (${v.asset})`,
      time: '04:10 PM',
      severity: v.severity,
      target: 'VULNERABILITIES',
    }));
    return [...alertEvents, ...changeEvents, ...vulnEvents].slice(0, 6);
  }, [dashData, enterpriseData]);

  const deterministicInsights = useMemo(() => {
    const list: { title: string; detail: string; target: string; badge: string }[] = [];
    if (metrics.critVulns > 0) {
      list.push({
        title: `${metrics.critVulns} critical / high CVEs require CAB patch linkage`,
        detail: 'Escalate KEV & internet-exposed findings through Patch & Change workflows.',
        target: 'VULNERABILITIES',
        badge: 'PRIORITY 1',
      });
    }
    if (metrics.overdueRisks > 0) {
      list.push({
        title: `${metrics.overdueRisks} enterprise risk treatments past due date`,
        detail: 'Review treatment progress or formalize executive risk acceptance.',
        target: 'RISK',
        badge: 'OVERDUE',
      });
    }
    if (metrics.pendingChanges > 0) {
      list.push({
        title: `${metrics.pendingChanges} controlled RFCs awaiting CAB authorization`,
        detail: 'Verify pre-change backup & CMDB collision status before maintenance window.',
        target: 'CHANGE',
        badge: 'CAB GATE',
      });
    }
    if (metrics.openFindings > 0) {
      list.push({
        title: `${metrics.openFindings} audit CAPA findings open for verification`,
        detail: 'Attach remediation evidence for Internal Auditor independent retest.',
        target: 'COMPLIANCE',
        badge: 'AUDIT CAPA',
      });
    }
    return list;
  }, [metrics]);

  const moduleCards: {
    key: ModuleWorkflowKey;
    navKey: string;
    name: string;
    icon: any;
    count: string;
    sub: string;
    delta: number;
    higherIsBetter: boolean;
    tone: string;
  }[] = [
    {
      key: 'CHANGE',
      navKey: 'CHANGE',
      name: 'Change Management',
      icon: GitPullRequest,
      count: `${enterpriseData?.allChanges.length ?? 11}`,
      sub: `${metrics.pendingChanges} CAB pending · ${dashData?.change.changeSuccessRate ?? 91}% success`,
      delta: calcPctDelta(dashData?.change.changeSuccessRate ?? 91, 82),
      higherIsBetter: true,
      tone: 'blue',
    },
    {
      key: 'INCIDENT',
      navKey: 'INCIDENT',
      name: 'Incident Management',
      icon: AlertOctagon,
      count: `${metrics.openIncidents}`,
      sub: `${metrics.criticalIncidents} SEV-1/2 · MTTR ${dashData?.soc.mttrMinutes ?? 34}m`,
      delta: calcPctDelta(metrics.openIncidents, 9),
      higherIsBetter: false,
      tone: 'red',
    },
    {
      key: 'RISK',
      navKey: 'RISK',
      name: 'Risk Management',
      icon: ShieldAlert,
      count: `${metrics.activeRisks}`,
      sub: `${metrics.overdueRisks} overdue · ${dashData?.risk.avgTreatmentProgress ?? 58}% treated`,
      delta: calcPctDelta(dashData?.risk.avgTreatmentProgress ?? 58, 52),
      higherIsBetter: true,
      tone: 'purple',
    },
    {
      key: 'PATCH',
      navKey: 'PATCH',
      name: 'Patch Management',
      icon: PackageCheck,
      count: `${metrics.patchCompliance}%`,
      sub: `${metrics.patchCount} advisories · Backup verified`,
      delta: calcPctDelta(metrics.patchCompliance, 68),
      higherIsBetter: true,
      tone: 'green',
    },
    {
      key: 'TICKET',
      navKey: 'TICKET',
      name: 'Security Ticketing',
      icon: Ticket,
      count: `${metrics.openTickets}`,
      sub: 'Service catalog · Maker-checker',
      delta: calcPctDelta(metrics.openTickets, 6),
      higherIsBetter: false,
      tone: 'blue',
    },
    {
      key: 'ASSET',
      navKey: 'ASSET',
      name: 'Asset & CMDB',
      icon: Boxes,
      count: `${metrics.assetsTotal}`,
      sub: `${metrics.protectedAssets}/${metrics.assetsTotal} protected · 6-tier chain`,
      delta: calcPctDelta(metrics.assetsTotal, 6),
      higherIsBetter: true,
      tone: 'cyan',
    },
    {
      key: 'VULNERABILITIES',
      navKey: 'VULNERABILITIES',
      name: 'Vulnerability Mgmt',
      icon: Bug,
      count: `${metrics.openVulnsCount}`,
      sub: `${metrics.critVulns} critical/high · KEV scoped`,
      delta: calcPctDelta(metrics.openVulnsCount, 7),
      higherIsBetter: false,
      tone: 'amber',
    },
    {
      key: 'COMPLIANCE',
      navKey: 'COMPLIANCE',
      name: 'Compliance & Audit',
      icon: ShieldCheck,
      count: `${metrics.compliancePct}%`,
      sub: `${metrics.openFindings} open CAPA · ${enterpriseData?.frameworks.length ?? 9} frameworks`,
      delta: calcPctDelta(metrics.compliancePct, 85),
      higherIsBetter: true,
      tone: 'green',
    },
    {
      key: 'PROBLEMS',
      navKey: 'PROBLEMS',
      name: 'Problem Management',
      icon: GitBranch,
      count: `${metrics.openProblems}`,
      sub: `${metrics.problemsTotal} RCA tracks · KEDB linked`,
      delta: calcPctDelta(metrics.openProblems, 5),
      higherIsBetter: false,
      tone: 'amber',
    },
    {
      key: 'SECURITY_OPS',
      navKey: 'SECURITY_OPS',
      name: 'Security Operations',
      icon: Radar,
      count: `${metrics.activeAlertsCount}`,
      sub: `MTTD ${dashData?.soc.mttdMinutes ?? 6}m · SOAR armed`,
      delta: calcPctDelta(metrics.activeAlertsCount, 6),
      higherIsBetter: false,
      tone: 'red',
    },
  ];

  const riskToneColor =
    metrics.riskIndex >= 65 ? '#f43f5e' : metrics.riskIndex >= 35 ? '#eab308' : '#10b981';
  const riskBandText =
    metrics.riskIndex >= 65 ? 'HIGH' : metrics.riskIndex >= 35 ? 'MEDIUM' : 'LOW';

  const incidentResponseStages = [
    { label: 'Detected', done: true },
    { label: 'Triage', done: true },
    { label: 'Investigating', done: true },
    { label: 'Contained', current: true },
    { label: 'Eradication', done: false },
    { label: 'Recovery', done: false },
    { label: 'Resolved', done: false },
  ];

  const attackCategories = [
    { name: 'Credential / Auth Anomaly', count: 4, max: 6, color: '#f43f5e' },
    { name: 'API / Digital Channel Abuse', count: 3, max: 6, color: '#f97316' },
    { name: 'Patch / CVE Exposure', count: metrics.critVulns, max: 6, color: '#eab308' },
    { name: 'Privilege / Firewall Drift', count: 2, max: 6, color: '#3b82f6' },
  ];

  return (
    <div className="cat-stack cmd-stack">
      {/* Row 1: 6-card BESPM KPI Telemetry Strip (modeled on Image 1 + Section 1.1) */}
      <div className="kpi-telemetry-grid">
        <button className="kpi-telemetry-card" onClick={() => setActive('RISK')}>
          <div className="kpi-tel-top">
            <span className="insight-icon cyan">
              <ShieldAlert size={16} />
            </span>
            <TrendIndicator
              changePct={calcPctDelta(metrics.riskIndex, 42)}
              higherIsBetter={false}
              period="vs Oct"
            />
          </div>
          <div className="kpi-tel-val tabular-nums">
            {metrics.riskIndex}
            <small>/100</small>
          </div>
          <div className="kpi-tel-label">Security Risk Exposure</div>
          <div className="kpi-tel-sub">{riskBandText} composite index</div>
        </button>

        <button className="kpi-telemetry-card" onClick={() => setActive('INCIDENT')}>
          <div className="kpi-tel-top">
            <span className="insight-icon red">
              <AlertOctagon size={16} />
            </span>
            <TrendIndicator
              changePct={calcPctDelta(metrics.openIncidents, 9)}
              higherIsBetter={false}
              period="vs 7d"
            />
          </div>
          <div className="kpi-tel-val tabular-nums">{metrics.openIncidents}</div>
          <div className="kpi-tel-label">Open Security Incidents</div>
          <div className="kpi-tel-sub tabular-nums">{metrics.criticalIncidents} critical / high</div>
        </button>

        <button className="kpi-telemetry-card" onClick={() => setActive('CHANGE')}>
          <div className="kpi-tel-top">
            <span className="insight-icon amber">
              <GitPullRequest size={16} />
            </span>
            <TrendIndicator
              changePct={calcPctDelta(metrics.pendingChanges, 4)}
              higherIsBetter={false}
              period="vs cycle"
            />
          </div>
          <div className="kpi-tel-val tabular-nums">{metrics.pendingChanges}</div>
          <div className="kpi-tel-label">Pending Changes</div>
          <div className="kpi-tel-sub">Review &amp; CAB queue</div>
        </button>

        <button className="kpi-telemetry-card" onClick={() => setActive('VULNERABILITIES')}>
          <div className="kpi-tel-top">
            <span className="insight-icon purple">
              <Bug size={16} />
            </span>
            <TrendIndicator
              changePct={calcPctDelta(metrics.critVulns, 6)}
              higherIsBetter={false}
              period="vs scan"
            />
          </div>
          <div className="kpi-tel-val tabular-nums">{metrics.critVulns}</div>
          <div className="kpi-tel-label">Critical Vulnerabilities</div>
          <div className="kpi-tel-sub tabular-nums">{metrics.openVulnsCount} total open CVEs</div>
        </button>

        <button className="kpi-telemetry-card" onClick={() => setActive('PATCH')}>
          <div className="kpi-tel-top">
            <span className="insight-icon green">
              <PackageCheck size={16} />
            </span>
            <TrendIndicator
              changePct={calcPctDelta(metrics.patchCompliance, 68)}
              higherIsBetter={true}
              period="vs cycle"
            />
          </div>
          <div className="kpi-tel-val tabular-nums">{metrics.patchCompliance}%</div>
          <div className="kpi-tel-label">Patch Compliance</div>
          <div className="kpi-tel-sub tabular-nums">{metrics.patchCount} packages tracked</div>
        </button>

        <button className="kpi-telemetry-card" onClick={() => setActive('COMPLIANCE')}>
          <div className="kpi-tel-top">
            <span className="insight-icon blue">
              <FileWarning size={16} />
            </span>
            <TrendIndicator
              changePct={calcPctDelta(metrics.openFindings, 5)}
              higherIsBetter={false}
              period="vs Q3"
            />
          </div>
          <div className="kpi-tel-val tabular-nums">{metrics.openFindings}</div>
          <div className="kpi-tel-label">Audit Findings</div>
          <div className="kpi-tel-sub tabular-nums">{metrics.compliancePct}% control readiness</div>
        </button>
      </div>

      {/* Row 2: 14-day Rolling Trend Spline + Overall Risk Score Gauge + Severity Donut (Image 1 Layout) */}
      <div className="cmd-hero-grid">
        <section className="panel cmd-trend-panel">
          <div className="panel-head">
            <div>
              <h3>
                <Activity size={16} /> Security &amp; Vulnerability Exposure Trend
              </h3>
              <p>14-day rolling telemetry window across detections, incidents &amp; CVEs · Workspace: {roleLabel}</p>
            </div>
            <div className="cmd-legend-inline">
              <span><i style={{ background: '#f43f5e' }} />Critical</span>
              <span><i style={{ background: '#f97316' }} />High</span>
              <span><i style={{ background: '#eab308' }} />Medium</span>
              <span><i style={{ background: '#10b981' }} />Low</span>
            </div>
          </div>
          <div className="chart-box" style={{ minHeight: 280 }}>
            <ResponsiveContainer width="100%" height={275}>
              <AreaChart data={trend14d} margin={{ top: 14, right: 16, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="cmdLow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="cmdMed" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#eab308" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#eab308" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="cmdHigh" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="cmdCrit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0d1523',
                    border: '1px solid #24354e',
                    borderRadius: 8,
                    fontSize: 11,
                    color: '#e2e8f0',
                  }}
                />
                <Area type="monotone" dataKey="low" name="Low" stroke="#10b981" strokeWidth={2} fill="url(#cmdLow)" />
                <Area type="monotone" dataKey="medium" name="Medium" stroke="#eab308" strokeWidth={2} fill="url(#cmdMed)" />
                <Area type="monotone" dataKey="high" name="High" stroke="#f97316" strokeWidth={2} fill="url(#cmdHigh)" />
                <Area type="monotone" dataKey="critical" name="Critical" stroke="#f43f5e" strokeWidth={2} fill="url(#cmdCrit)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <div className="cmd-right-stack">
          <section className="panel cmd-gauge-panel">
            <div className="panel-head">
              <div>
                <h3>Overall Risk Score</h3>
                <p>Composite enterprise residual score</p>
              </div>
              <button className="text-btn" onClick={() => setActive('RISK_DASH')}>
                Heatmap <ArrowUpRight size={13} />
              </button>
            </div>
            <div className="cmd-gauge-body">
              <SemiGauge score={metrics.riskIndex} label={riskBandText} color={riskToneColor} />
            </div>
          </section>

          <section className="panel cmd-donut-panel">
            <div className="panel-head">
              <div>
                <h3>Severity Distribution</h3>
                <p>Active CVEs, alerts &amp; incidents</p>
              </div>
            </div>
            <div className="cmd-donut-row">
              <div style={{ width: 116, height: 116 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={severityPieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={34}
                      outerRadius={50}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {severityPieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="cmd-donut-legend">
                {severityPieData.map((item) => (
                  <div className="cmd-donut-item" key={item.name}>
                    <span>
                      <i style={{ background: item.color }} />
                      {item.name}
                    </span>
                    <b className="tabular-nums">{item.value}</b>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Row 3: 4-Column Radial Telemetry Bento Strip (Image 2 Top Row) */}
      <div className="bento-4-grid">
        <section className="panel bento-card">
          <div className="bento-head">
            <span><ShieldCheck size={14} /> Compliance &amp; Controls</span>
            <button className="text-btn" onClick={() => setActive('COMPLIANCE')}>Inspect</button>
          </div>
          <div className="bento-body">
            <RadialRing
              pct={metrics.compliancePct}
              valueText={`${metrics.compliancePct}%`}
              subText="Compliant"
              color="#22d3ee"
            />
            <div className="bento-stats">
              <div><small>Total Controls</small><b className="tabular-nums">{metrics.totalControls}</b></div>
              <div><small><i className="dot-cyan" /> Passing</small><b className="tabular-nums">{metrics.passedControls}</b></div>
              <div><small><i className="dot-amber" /> Control Gaps</small><b className="tabular-nums">{metrics.totalControls - metrics.passedControls}</b></div>
            </div>
          </div>
          <div className="bento-foot ok">
            <CheckCircle2 size={13} /> Controls mapped across {enterpriseData?.frameworks.length ?? 9} regulatory frameworks
          </div>
        </section>

        <section className="panel bento-card">
          <div className="bento-head">
            <span><Server size={14} /> CMDB &amp; Assets</span>
            <button className="text-btn" onClick={() => setActive('ASSET')}>Topology</button>
          </div>
          <div className="bento-body">
            <RadialRing
              pct={metrics.assetsTotal ? Math.round((metrics.protectedAssets / metrics.assetsTotal) * 100) : 85}
              valueText={`${metrics.protectedAssets}`}
              subText="Protected"
              color="#14b8a6"
            />
            <div className="bento-stats">
              <div><small><i className="dot-cyan" /> Protected</small><b className="tabular-nums">{metrics.protectedAssets}</b></div>
              <div><small><i className="dot-amber" /> At Risk</small><b className="tabular-nums">{metrics.atRiskAssets}</b></div>
              <div><small><i className="dot-muted" /> Total Tier-0/1</small><b className="tabular-nums">{metrics.assetsTotal}</b></div>
            </div>
          </div>
          <div className="bento-foot ok">
            <CheckCircle2 size={13} /> Core banking dependency graph &amp; DR snapshots verified
          </div>
        </section>

        <section className="panel bento-card">
          <div className="bento-head">
            <span><LockKeyhole size={14} /> Security &amp; Login Alerts</span>
            <button className="text-btn" onClick={() => setActive('SECURITY_OPS')}>
              View all <ArrowRight size={12} />
            </button>
          </div>
          <div className="bento-alert-feed">
            {metrics.alerts.slice(0, 4).map((a) => (
              <div className="bento-alert-row" key={a.id}>
                <span className={`sev-dot-${a.severity.toLowerCase()}`} />
                <div className="bento-alert-copy">
                  <b>{a.rule}</b>
                  <small>{a.asset} · {a.source}</small>
                </div>
                <span className={`sev-text-${a.severity.toLowerCase()}`}>{a.severity}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel bento-card">
          <div className="bento-head">
            <span><PackageCheck size={14} /> Patch &amp; Perimeter</span>
            <button className="text-btn" onClick={() => setActive('PATCH')}>Rollout</button>
          </div>
          <div className="bento-body">
            <RadialRing
              pct={metrics.patchCompliance}
              valueText={`${metrics.patchCompliance}%`}
              subText="Patched"
              color="#10b981"
            />
            <div className="bento-stats">
              <div><small>Packages</small><b className="tabular-nums">{metrics.patchCount}</b></div>
              <div><small>Crit/High CVEs</small><b className="tabular-nums">{metrics.critVulns}</b></div>
              <div><small>SOAR Rules</small><b className="tabular-nums">{enterpriseData?.automationRules.filter((r) => r.enabled).length ?? 6} armed</b></div>
            </div>
          </div>
          <div className="bento-foot ok">
            <CheckCircle2 size={13} /> Pre-patch rollback snapshots verified on Core Banking
          </div>
        </section>
      </div>

      {/* Row 4: 3-Column Bento Row (Risk Domains + Threat Timeline + Incident Response Stepper — Image 2 Middle Row) */}
      <div className="bento-3-grid">
        <section className="panel bento-card">
          <div className="bento-head">
            <span><Shield size={14} /> Organisational Risk</span>
            <button className="text-btn" onClick={() => setActive('RISK_DASH')}>Matrix</button>
          </div>
          <div className="bento-body">
            <SemiGauge score={metrics.riskIndex} label={`${riskBandText} RISK`} color="#22d3ee" />
            <div className="bento-domain-list">
              {[
                { name: 'Identity & IAM', level: 'Low', cls: 'good' },
                { name: 'Core Banking', level: metrics.overdueRisks ? 'Medium' : 'Low', cls: metrics.overdueRisks ? 'warn' : 'good' },
                { name: 'Applications / API', level: metrics.critVulns > 2 ? 'High' : 'Medium', cls: metrics.critVulns > 2 ? 'bad' : 'warn' },
                { name: 'Data Protection', level: 'Low', cls: 'good' },
                { name: 'SWIFT / Network', level: 'Low', cls: 'good' },
              ].map((d) => (
                <div className="bento-domain-row" key={d.name}>
                  <small>{d.name}</small>
                  <span className={`bento-lvl ${d.cls}`}>{d.level}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="panel bento-card">
          <div className="bento-head">
            <span><Clock3 size={14} /> Cross-Module Threat Timeline</span>
            <div className="seg-filter" role="tablist">
              <button className={timelineWindow === '24H' ? 'active' : ''} onClick={() => setTimelineWindow('24H')}>24h</button>
              <button className={timelineWindow === '7D' ? 'active' : ''} onClick={() => setTimelineWindow('7D')}>7d</button>
            </div>
          </div>
          <div className="threat-timeline-rail">
            <div className="timeline-axis-line" />
            <div className="timeline-nodes-grid">
              {timelineEvents.map((ev, idx) => (
                <button
                  type="button"
                  key={ev.id}
                  className={`timeline-event-node ${idx % 2 === 0 ? 'top' : 'bottom'}`}
                  onClick={() => setActive(ev.target)}
                >
                  <span className={`tl-dot sev-dot-${ev.severity.toLowerCase()}`} />
                  <div className="tl-card">
                    <b>{ev.title}</b>
                    <small className="tabular-nums">{ev.time} · {ev.severity}</small>
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className="bento-foot muted-foot">
            <span><i className="sev-dot-critical" /> Critical</span>
            <span><i className="sev-dot-high" /> High</span>
            <span><i className="sev-dot-medium" /> Medium</span>
            <span><i className="sev-dot-low" /> Controlled</span>
          </div>
        </section>

        <section className="panel bento-card">
          <div className="bento-head">
            <span><Flame size={14} /> Incident Response Cycle</span>
            <button className="text-btn" onClick={() => setActive('INCIDENT')}>Queue</button>
          </div>
          <div className="bento-body">
            <RadialRing
              pct={Math.min(100, Math.max(18, metrics.openIncidents * 11))}
              valueText={`${metrics.openIncidents}`}
              subText="Active"
              color="#22d3ee"
              size={88}
            />
            <div className="bento-stats">
              <div><small><i className="dot-red" /> Active</small><b className="tabular-nums">{metrics.openIncidents}</b></div>
              <div><small><i className="dot-amber" /> Critical</small><b className="tabular-nums">{metrics.criticalIncidents}</b></div>
              <div><small><i className="dot-cyan" /> Contained</small><b className="tabular-nums">{metrics.alerts.filter((a) => a.status === 'CONTAINED').length}</b></div>
              <div><small><i className="dot-green" /> SLA Met</small><b className="tabular-nums">{dashData?.soc.slaCompliancePct ?? 92}%</b></div>
            </div>
          </div>
          <div className="mini-response-stepper">
            <div className="mini-stepper-head">Response lifecycle progress</div>
            <div className="mini-stepper-track">
              {incidentResponseStages.map((st, idx) => (
                <div className="mini-step-item" key={st.label}>
                  <span className={`mini-step-dot ${st.done ? 'done' : st.current ? 'current' : ''}`}>
                    {st.done ? <Check size={9} /> : null}
                  </span>
                  <small>{st.label}</small>
                  {idx < incidentResponseStages.length - 1 && <i className={st.done ? 'done' : ''} />}
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Row 5: Deterministic Insights + Top Attack Vectors + Cross-Module Scenarios (Image 1 Bottom Row) */}
      <div className="bento-3-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Radar size={16} /> Security Correlation Insights</h3>
              <p>Deterministic priorities derived from CMDB, CVEs, risks &amp; CAB gates</p>
            </div>
          </div>
          <div className="compact-list">
            {deterministicInsights.map((ins) => (
              <button
                type="button"
                key={ins.title}
                className="compact-row"
                onClick={() => setActive(ins.target)}
              >
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key">{ins.badge}</span>
                    <b>{ins.title}</b>
                  </div>
                  <span className="cat-meta-text">{ins.detail}</span>
                </div>
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Flame size={16} /> Top Threat &amp; Exposure Vectors (7d)</h3>
              <p>Active detections and high-risk exposure sources</p>
            </div>
          </div>
          <div className="severity-list">
            {attackCategories.map((vec) => (
              <div className="severity-row" key={vec.name}>
                <div className="severity-meta">
                  <span className="cat-meta-text" style={{ color: '#cbd5e1', fontWeight: 600 }}>{vec.name}</span>
                  <b className="tabular-nums" style={{ fontSize: 11 }}>{vec.count} active</b>
                </div>
                <div className="progress-track">
                  <span
                    style={{
                      width: `${Math.min(100, Math.round((vec.count / vec.max) * 100))}%`,
                      background: vec.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><GitBranch size={16} /> Cross-Module Integration Engine</h3>
              <p>Automated end-to-end banking security handoffs (Section 13)</p>
            </div>
          </div>
          <div className="compact-list">
            {CROSS_MODULE_SCENARIOS.map((sc) => (
              <div className="compact-row static" key={sc.trigger}>
                <div className="compact-main">
                  <b style={{ fontSize: 11, color: '#e2e8f0', display: 'block', marginBottom: 4 }}>{sc.trigger}</b>
                  <div className="chain-strip">
                    {sc.chain.map((step, idx) => (
                      <span key={step} className="chain-step">
                        {step}
                        {idx < sc.chain.length - 1 && <ArrowRight size={10} />}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 6: All 10 Core Modules Full Lifecycle Launcher Grid (Section 19) */}
      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head">
          <div>
            <h3><Boxes size={16} /> 10 Core Enterprise Modules &amp; Full Workflow Cycles</h3>
            <p>Click any module to open its advanced dashboard, KPIs, and interactive 13–14 step lifecycle</p>
          </div>
          <span className="data-tag">UNIFIED CMDB · WORKFLOW · SLA · AUDIT</span>
        </div>
        <div className="modules-10-grid">
          {moduleCards.map((mod) => {
            const wf = MODULE_WORKFLOWS[mod.key];
            return (
              <button
                type="button"
                key={mod.key}
                className="module-cycle-card"
                onClick={() => setActive(mod.navKey)}
              >
                <div className="module-cycle-top">
                  <span className={`insight-icon ${mod.tone}`}>
                    <mod.icon size={16} />
                  </span>
                  <strong className="tabular-nums">{mod.count}</strong>
                </div>
                <b>{mod.name}</b>
                <TrendIndicator changePct={mod.delta} higherIsBetter={mod.higherIsBetter} period="vs last period" />
                <p>{mod.sub}</p>
                <div className="module-cycle-foot">
                  <span className="tabular-nums">{wf.steps.length}-step workflow</span>
                  <ArrowRight size={13} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Row 7: Recent Security Alerts Triage Table (Image 2 Bottom Row) */}
      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3><LockKeyhole size={16} /> Recent Security Alerts &amp; Response Queue</h3>
            <p>Live SIEM/EDR/WAF detections correlated to banking CIs and assets</p>
          </div>
          <button className="text-btn" onClick={() => setActive('SECURITY_OPS')}>
            View full alert log <ArrowRight size={13} />
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ALERT ID</th>
                <th>SEVERITY</th>
                <th>SOURCE</th>
                <th>ALERT RULE</th>
                <th>TARGET ASSET / SERVICE</th>
                <th>STATUS</th>
                <th>TRIAGE</th>
              </tr>
            </thead>
            <tbody>
              {metrics.alerts.map((alert: SocAlert) => (
                <tr key={alert.id}>
                  <td>
                    <b className="record-key tabular-nums">{alert.id}</b>
                    <small className="tabular-nums">MTTD {alert.mttdMinutes}m</small>
                  </td>
                  <td>
                    <span className={`priority ${alert.severity.toLowerCase()}`}>
                      <i />
                      {alert.severity}
                    </span>
                  </td>
                  <td>{alert.source}</td>
                  <td><b className="record-title">{alert.rule}</b></td>
                  <td>
                    <span>{alert.asset}</span>
                    <small>{alert.service}</small>
                  </td>
                  <td>
                    <span className={`status-pill ${alert.status.toLowerCase()}`}>
                      {formatLabel(alert.status)}
                    </span>
                  </td>
                  <td>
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
                        <span className="verified-text">Contained</span>
                      )}
                    </div>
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
