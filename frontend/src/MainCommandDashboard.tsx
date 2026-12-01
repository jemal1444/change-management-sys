import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  Boxes,
  Bug,
  FileWarning,
  GitBranch,
  GitPullRequest,
  LockKeyhole,
  PackageCheck,
  Radar,
  ShieldAlert,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { DashboardCategoriesData, SocAlert, WorkRecord } from './api';
import { EnterpriseOverviewData } from './enterpriseApi';
import { TelemetryCommandDeck } from './TelemetryCommandDeck';
import { calcPctDelta, TrendIndicator } from './TrendIndicator';
import { MODULE_WORKFLOWS, ModuleWorkflowKey } from './workflows';

const CLOSED = new Set(['CLOSED', 'RESOLVED', 'REJECTED', 'COMPLETED', 'VERIFIED_CLOSED', 'VERIFIED']);

function formatLabel(s: string) {
  return s.replaceAll('_', ' ').toLowerCase();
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
  const [selectedScope, setSelectedScope] = useState('ALL');
  const [selectedSeverity, setSelectedSeverity] = useState<string | null>(null);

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
      compliancePct,
      passedControls,
      totalControls,
      assetsTotal: assets.length,
      protectedAssets,
      atRiskAssets,
      activeAlertsCount,
      alerts,
      openProblems,
      problemsTotal: problems.length,
      openTickets,
      activeRisks,
      overdueRisks,
    };
  }, [dashData, enterpriseData, records]);

  const overviewSpark = useMemo(() => {
    const base = (dashData?.soc.responseTrend || []).map((pt) => ({
      label: pt.day,
      value: pt.critical * 3 + pt.high * 2 + pt.medium,
    }));
    if (base.length) return base;
    return [
      { label: 'D-6', value: 18 },
      { label: 'D-5', value: 24 },
      { label: 'D-4', value: 21 },
      { label: 'D-3', value: 29 },
      { label: 'D-2', value: 25 },
      { label: 'D-1', value: 32 },
      { label: 'Today', value: Math.max(12, metrics.activeAlertsCount * 4 + metrics.critVulns * 2) },
    ];
  }, [dashData, metrics.activeAlertsCount, metrics.critVulns]);

  const severityCounts = useMemo(() => {
    const vulns = enterpriseData?.vulnerabilities || [];
    const incs = dashData?.soc.incidents || [];
    const alerts = dashData?.soc.alerts || [];
    const countSev = (sev: string) =>
      vulns.filter((v) => v.severity === sev).length +
      incs.filter((i) => i.priority === sev).length +
      alerts.filter((a) => a.severity === sev).length;

    const crit = Math.max(2, countSev('CRITICAL'));
    const high = Math.max(4, countSev('HIGH'));
    const med = Math.max(5, countSev('MEDIUM'));
    const low = Math.max(3, countSev('LOW'));
    return { crit, high, med, low, total: crit + high + med + low };
  }, [enterpriseData, dashData]);

  const topologyNodes = useMemo(
    () => [
      {
        id: 'cbs',
        label: 'Core Banking (CBS)',
        sub: 'active alerts',
        x: 132,
        y: 82,
        count: metrics.alerts.filter((a) => a.service.includes('Core')).length,
        status: (metrics.alerts.some((a) => a.service.includes('Core') && a.severity === 'CRITICAL')
          ? 'alert'
          : 'nominal') as 'alert' | 'warn' | 'nominal',
        scopeKey: 'CORE',
      },
      {
        id: 'payments',
        label: 'Payment Switch / SWIFT',
        sub: 'pending controls',
        x: 320,
        y: 44,
        count: metrics.alerts.filter((a) => a.service.includes('Pay')).length + metrics.pendingChanges,
        status: (metrics.pendingChanges > 2 ? 'warn' : 'nominal') as 'alert' | 'warn' | 'nominal',
        scopeKey: 'PAYMENTS',
      },
      {
        id: 'digital',
        label: 'Digital Banking APIs',
        sub: 'open CVEs / events',
        x: 508,
        y: 82,
        count: metrics.criticalIncidents,
        status: (metrics.criticalIncidents > 0 ? 'alert' : 'nominal') as 'alert' | 'warn' | 'nominal',
        scopeKey: 'DIGITAL',
      },
      {
        id: 'db',
        label: 'Oracle & DB Cluster',
        sub: 'CVEs tracked',
        x: 118,
        y: 222,
        count: metrics.critVulns,
        status: (metrics.critVulns > 1 ? 'warn' : 'nominal') as 'alert' | 'warn' | 'nominal',
        scopeKey: 'DATA',
      },
      {
        id: 'iam',
        label: 'Identity & HSM Vault',
        sub: 'active rules',
        x: 522,
        y: 222,
        count: enterpriseData?.automationRules.filter((r) => r.enabled).length ?? 6,
        status: 'nominal' as const,
        scopeKey: 'IAM',
      },
      {
        id: 'dmz',
        label: 'DMZ & WAF Perimeter',
        sub: 'open tickets',
        x: 320,
        y: 262,
        count: metrics.openTickets,
        status: (metrics.openTickets > 2 ? 'warn' : 'nominal') as 'alert' | 'warn' | 'nominal',
        scopeKey: 'NETWORK',
      },
    ],
    [metrics, enterpriseData]
  );

  const visibleAlerts = useMemo(() => {
    return metrics.alerts.filter((a) => {
      if (selectedSeverity && a.severity !== selectedSeverity) return false;
      if (selectedScope === 'CORE' && !a.service.toLowerCase().includes('core')) return false;
      if (selectedScope === 'DIGITAL' && !a.service.toLowerCase().includes('digital')) return false;
      if (selectedScope === 'PAYMENTS' && !a.service.toLowerCase().includes('pay')) return false;
      return true;
    });
  }, [metrics.alerts, selectedSeverity, selectedScope]);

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

  const frameworksTop4 = (enterpriseData?.frameworks || []).slice(0, 4);

  return (
    <div className="cat-stack cmd-stack">
      <TelemetryCommandDeck
        overviewTitle="Security Exposure Overview"
        overviewSubtitle={`Real-time posture · Workspace: ${roleLabel}`}
        overviewSpark={overviewSpark}
        overviewSparkColor="#f43f5e"
        overviewMetrics={[
          {
            label: 'Total Events',
            value: severityCounts.total,
            deltaPct: calcPctDelta(severityCounts.total, 19),
            higherIsBetter: false,
          },
          {
            label: 'High / Crit',
            value: severityCounts.crit + severityCounts.high,
            deltaPct: calcPctDelta(severityCounts.crit + severityCounts.high, 9),
            higherIsBetter: false,
          },
          {
            label: 'Medium',
            value: severityCounts.med,
            deltaPct: calcPctDelta(severityCounts.med, 6),
            higherIsBetter: false,
          },
          {
            label: 'Controlled',
            value: `${metrics.compliancePct}%`,
            deltaPct: calcPctDelta(metrics.compliancePct, 85),
            higherIsBetter: true,
          },
        ]}
        breakdownTitle="Active Exposure Breakdown"
        breakdownSubtitle="By Severity"
        breakdownTotal={severityCounts.total}
        breakdownSlices={[
          { name: 'Critical', value: severityCounts.crit, color: '#f43f5e', filterKey: 'CRITICAL' },
          { name: 'High', value: severityCounts.high, color: '#f97316', filterKey: 'HIGH' },
          { name: 'Medium', value: severityCounts.med, color: '#eab308', filterKey: 'MEDIUM' },
          { name: 'Low', value: severityCounts.low, color: '#10b981', filterKey: 'LOW' },
        ]}
        onSelectBreakdown={(sev) =>
          setSelectedSeverity((prev) => (prev === sev ? null : sev || null))
        }
        feedTitle="Live Security Activity Feed"
        feedSubtitle={selectedSeverity ? `Filtered: ${selectedSeverity}` : 'Cross-module telemetry'}
        feedItems={visibleAlerts.map((a, idx) => ({
          id: a.id,
          severity: (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(a.severity)
            ? a.severity
            : 'MEDIUM') as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW',
          title: a.rule,
          subtitle: `${a.asset} · ${a.source}`,
          timestamp: idx === 0 ? '14:35:22' : idx === 1 ? '14:31:10' : idx === 2 ? '14:18:04' : '13:52:40',
          onClick: () => setActive('SECURITY_OPS'),
        }))}
        hubTitle="Banking Infrastructure Topology & Governance Hub"
        hubSubtitle="Interactive cross-domain security, change & patch control plane"
        hubScopes={[
          { key: 'ALL', label: 'All Banking Domains' },
          { key: 'CORE', label: 'Core Banking (CBS)' },
          { key: 'PAYMENTS', label: 'Payment Switch' },
          { key: 'DIGITAL', label: 'Digital Channels' },
          { key: 'DATA', label: 'Oracle & Data Cluster' },
          { key: 'NETWORK', label: 'DMZ & Perimeter' },
        ]}
        selectedScope={selectedScope}
        onSelectScope={setSelectedScope}
        hubCenterHeadline={
          metrics.criticalIncidents > 0 ? 'CONTAINMENT GUARD ACTIVE' : 'BANK INFRASTRUCTURE PROTECTED'
        }
        hubCenterSubline={`Posture ${metrics.posture}/100 · ${metrics.protectedAssets}/${metrics.assetsTotal} CIs nominal`}
        hubCenterTone={metrics.criticalIncidents > 1 ? 'alert' : metrics.pendingChanges > 0 ? 'warn' : 'nominal'}
        topologyNodes={topologyNodes}
        infraCards={[
          {
            id: 'endpoints',
            title: 'Endpoints & CIs',
            subtitle: 'CMDB Protection',
            icon: 'endpoints',
            primaryLabel: 'Protected',
            primaryValue: metrics.protectedAssets,
            secondaryLabel: 'At Risk',
            secondaryValue: metrics.atRiskAssets,
            sparkData: [
              { t: '1', v: 78 },
              { t: '2', v: 82 },
              { t: '3', v: 80 },
              { t: '4', v: 85 },
              { t: '5', v: 88 },
            ],
            onClick: () => setActive('ASSET'),
          },
          {
            id: 'patch',
            title: 'Patch & Core DB',
            subtitle: 'Fleet Readiness',
            icon: 'database',
            primaryLabel: 'Compliant',
            primaryValue: `${metrics.patchCompliance}%`,
            secondaryLabel: 'Crit CVEs',
            secondaryValue: metrics.critVulns,
            sparkData: [
              { t: '1', v: 66 },
              { t: '2', v: 72 },
              { t: '3', v: 76 },
              { t: '4', v: 81 },
              { t: '5', v: metrics.patchCompliance },
            ],
            onClick: () => setActive('PATCH'),
          },
          {
            id: 'network',
            title: 'Network & CAB',
            subtitle: 'Change & Perimeter',
            icon: 'network',
            primaryLabel: 'Success Rate',
            primaryValue: `${dashData?.change.changeSuccessRate ?? 91}%`,
            secondaryLabel: 'CAB Queue',
            secondaryValue: metrics.pendingChanges,
            sparkData: [
              { t: '1', v: 84 },
              { t: '2', v: 88 },
              { t: '3', v: 89 },
              { t: '4', v: 90 },
              { t: '5', v: dashData?.change.changeSuccessRate ?? 91 },
            ],
            onClick: () => setActive('CHANGE'),
          },
        ]}
        engineTitle="Governance & SOAR Engine"
        engineSubtitle="Automated workflow enforcement"
        engineProgressLabel="Control Automation & Readiness"
        engineProgressPct={metrics.posture}
        engineStages={[
          {
            id: 'inc-gate',
            label: 'Incident Triage & Containment',
            meta: `${metrics.openIncidents} active · MTTD ${dashData?.soc.mttdMinutes ?? 6}m`,
            active: metrics.openIncidents > 0,
            onClick: () => setActive('INCIDENT'),
          },
          {
            id: 'chg-gate',
            label: 'CAB Maker-Checker Gate',
            meta: `${metrics.pendingChanges} awaiting sign-off`,
            active: metrics.pendingChanges > 0,
            onClick: () => setActive('CHANGE'),
          },
          {
            id: 'pat-gate',
            label: 'Rollout & Snapshot Verification',
            meta: `${metrics.patchCompliance}% fleet compliant`,
            onClick: () => setActive('PATCH'),
          },
          {
            id: 'tkt-gate',
            label: 'Security Desk & SLA Routing',
            meta: `${metrics.openTickets} tickets tracked`,
            onClick: () => setActive('TICKET'),
          },
        ]}
        vectorsTitle="Top Risk & Threat Drivers"
        vectorsSubtitle="By Share of Exposure"
        vectors={[
          { name: 'Auth / Privilege Drift', pct: 39, valueText: '38.7%', color: '#f43f5e' },
          { name: 'Unpatched CVEs', pct: 26, valueText: '25.9%', color: '#f97316' },
          { name: 'API / Digital Channel', pct: 18, valueText: '18.1%', color: '#eab308' },
          { name: 'Firewall / ACL Queue', pct: 12, valueText: '11.4%', color: '#f59e0b' },
          { name: 'Third-Party Access', pct: 6, valueText: '5.9%', color: '#10b981' },
        ]}
        complianceTitle="Compliance Status"
        complianceSubtitle="Regulatory Framework Readiness"
        complianceRings={
          frameworksTop4.length
            ? frameworksTop4.map((f) => ({
                label: f.name.split(' ')[0],
                subLabel: f.readinessPct >= 85 ? 'Compliant' : 'In Review',
                pct: f.readinessPct,
                color: f.readinessPct >= 85 ? '#10b981' : '#38bdf8',
                onClick: () => setActive('COMPLIANCE'),
              }))
            : [
                { label: 'ISO 27001', subLabel: 'Compliant', pct: 92, color: '#10b981', onClick: () => setActive('COMPLIANCE') },
                { label: 'PCI-DSS', subLabel: 'Compliant', pct: 89, color: '#22d3ee', onClick: () => setActive('COMPLIANCE') },
                { label: 'SOC 2', subLabel: 'Compliant', pct: 87, color: '#38bdf8', onClick: () => setActive('COMPLIANCE') },
                { label: 'CB-REG', subLabel: 'Compliant', pct: 91, color: '#10b981', onClick: () => setActive('COMPLIANCE') },
              ]
        }
        complianceActionLabel="View Compliance Report"
        onComplianceAction={() => setActive('COMPLIANCE')}
      />

      {/* Row 2: 6-card BESPM KPI Telemetry Strip with Trend Indicators */}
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
          <div className="kpi-tel-sub">
            {metrics.riskIndex >= 65 ? 'HIGH' : metrics.riskIndex >= 35 ? 'MEDIUM' : 'LOW'} composite index
          </div>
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

      {/* Row 3: All 10 Core Modules Full Lifecycle Launcher Grid */}
      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head">
          <div>
            <h3><Boxes size={16} /> 10 Core Enterprise Modules &amp; Full Workflow Cycles</h3>
            <p>Click any module to open its telemetry command dashboard and interactive 13–14 step lifecycle</p>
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

      {/* Row 4: Recent Security Alerts Triage Table */}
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
              {visibleAlerts.map((alert: SocAlert) => (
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
