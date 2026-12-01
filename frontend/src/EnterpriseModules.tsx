import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bug,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  CloudCog,
  Database,
  FileWarning,
  GitBranch,
  GitPullRequest,
  KeyRound,
  LockKeyhole,
  Play,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  assessChange,
  closeChange,
  createChange,
  decideChange,
  failChange,
  recordImplementation,
  rollbackChange,
  scheduleChange,
  startChange,
  submitChange,
} from './changeApi';
import {
  ChangeAuditEvent,
  CmdbAsset,
  EnterpriseOverviewData,
  getChangeHistory,
  testIntegrationConnector,
  WorkflowEntityDomain,
} from './enterpriseApi';
import { AuthUser } from './auth';
import {
  ConnectorDeliveryWorkersPanel,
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
                Phase 05 maker-checker enforcement: requesters and implementers cannot approve their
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

export function ChangeWorkspaceView({
  data,
  mode,
  onReload,
  onAdvanceWorkflow,
  onNavigate,
  busyId,
}: {
  data: EnterpriseOverviewData;
  mode: 'CHANGE' | 'CALENDAR';
  onReload: () => Promise<void>;
  onAdvanceWorkflow?: (domain: WorkflowEntityDomain, id: string, stepIndex: number) => Promise<void>;
  onNavigate?: (target: string) => void;
  busyId?: string | null;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedScope, setSelectedScope] = useState('ALL');
  const [audits, setAudits] = useState<ChangeAuditEvent[]>([]);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [failureNote, setFailureNote] = useState('');
  const [retroNote, setRetroNote] = useState('');
  const [showNewRfc, setShowNewRfc] = useState(false);
  const [rfcSearch, setRfcSearch] = useState('');
  const [rfcFilter, setRfcFilter] = useState<'ALL' | 'PENDING_APPROVAL' | 'SCHEDULED' | 'COMPLETED' | 'FAILED'>('ALL');
  const [rfcForm, setRfcForm] = useState({
    title: '',
    description: '',
    changeType: 'CORE_BANKING',
    priority: 'HIGH',
    businessService: 'Core Banking',
    affectedSystem: 'CBS Oracle Cluster',
    affectedAssets: 'CBS-DB-PROD-01',
    implementer: 'dba-team',
    businessJustification: '',
    implementationPlan: '',
    testPlan: '',
    rollbackPlan: '',
    backupVerified: true,
  });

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
      return `${c.changeKey} ${c.title} ${c.businessService || ''} ${c.affectedAssets || ''}`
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

  const runLifecycle = async (fn: () => Promise<unknown>) => {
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
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRfc = async () => {
    if (!rfcForm.title.trim() || !rfcForm.description.trim()) return;
    await runLifecycle(async () => {
      const created = await createChange({
        ...rfcForm,
        changeType: rfcForm.changeType as any,
      });
      setShowNewRfc(false);
      setRfcForm({ ...rfcForm, title: '', description: '' });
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
      {mode === 'CHANGE' && (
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

      {mode === 'CHANGE' && (
        <WorkflowCycleStepper
          domain="CHANGE"
          variant="board"
          stepCounts={stepCounts}
          selectedFilterStep={selectedStep}
          onSelectStep={setSelectedStep}
        />
      )}

      {mode === 'CHANGE' && (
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

      {mode === 'CHANGE' && (
        <section className="panel table-panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <div>
              <h3>
                <GitPullRequest size={16} /> Controlled Change Requests (Phase 06)
              </h3>
              <p>
                Click any RFC to inspect test evidence, rollback plan, 4-stage approvals, and audit
                history.
              </p>
            </div>
            <div className="heatmap-head-controls">
              <div className="seg-filter" role="tablist" aria-label="Filter RFCs">
                {(
                  [
                    { id: 'ALL', label: `All (${data.allChanges.length})` },
                    { id: 'PENDING_APPROVAL', label: `Pending CAB (${cabPendingCount})` },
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
                  <th>RISK SCORE</th>
                  <th>STAGE / STATUS</th>
                  <th>BACKUP</th>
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
                      <td>{formatStatus(c.changeType)}</td>
                      <td className="tabular-nums">{c.riskScore ?? 'Pending'}</td>
                      <td>
                        <span className={`status-pill ${c.status.toLowerCase()}`}>
                          {formatStatus(c.status)}
                        </span>
                      </td>
                      <td>{c.backupVerified ? 'Verified' : 'Required'}</td>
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
                  <span className={`status-pill ${selectedChange.status.toLowerCase()}`}>
                    {formatStatus(selectedChange.status)}
                  </span>
                  <span className="cat-meta-text">
                    {formatStatus(selectedChange.changeType)} · Priority {selectedChange.priority}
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
                <small>Business service &amp; system</small>
                <b>
                  {selectedChange.businessService || '—'} · {selectedChange.affectedSystem || '—'}
                </b>
              </div>
              <div>
                <small>Affected assets</small>
                <b>{selectedChange.affectedAssets || '—'}</b>
              </div>
              <div>
                <small>Requester / Implementer</small>
                <b>
                  {selectedChange.requester} / {selectedChange.implementer || 'Unassigned'}
                </b>
              </div>
              <div>
                <small>Backup &amp; risk score</small>
                <b className="tabular-nums">
                  {selectedChange.backupVerified ? 'Backup verified' : 'Not verified'} · Score{' '}
                  {selectedChange.riskScore ?? 'Unassessed'}
                </b>
              </div>
              <div>
                <small>Implementation plan</small>
                <b>{selectedChange.implementationPlan || 'Not provided'}</b>
              </div>
              <div>
                <small>Rollback plan</small>
                <b>{selectedChange.rollbackPlan || 'Not provided'}</b>
              </div>
            </div>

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
                {selectedChange.status === 'DRAFT' && (
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() => runLifecycle(() => submitChange(selectedChange.id))}
                  >
                    Submit for assessment
                  </button>
                )}
                {selectedChange.status === 'ASSESSMENT' && (
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() =>
                      runLifecycle(() =>
                        assessChange(selectedChange.id, {
                          riskScore: 10,
                          securityImpact: 'Reviewed via BITSCOM governance gate.',
                          businessImpact: 'Planned within approved low-traffic window.',
                        })
                      )
                    }
                  >
                    Complete risk assessment
                  </button>
                )}
                {selectedChange.status === 'PENDING_APPROVAL' && (
                  <>
                    <button
                      className="btn-primary"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          decideChange(selectedChange.id, {
                            stage: selectedChange.nextStage || 'CAB',
                            decision: 'APPROVE',
                            comments: 'Approved in Phase 06 RFC Inspector',
                          })
                        )
                      }
                    >
                      Approve stage ({selectedChange.nextStage || 'CAB'})
                    </button>
                    <button
                      className="btn-inline danger"
                      disabled={busy}
                      onClick={() =>
                        runLifecycle(() =>
                          decideChange(selectedChange.id, {
                            stage: selectedChange.nextStage || 'CAB',
                            decision: 'REJECT',
                            comments: 'Returned / rejected pending additional evidence',
                          })
                        )
                      }
                    >
                      Reject
                    </button>
                  </>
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

      {showNewRfc && (
        <div className="modal-backdrop" onClick={() => setShowNewRfc(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>Create full banking RFC</h2>
                <p>Phase 06 controlled change registration with mandatory rollback &amp; backup check.</p>
              </div>
              <button className="icon-btn" onClick={() => setShowNewRfc(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="form-grid">
              <label>
                Change category
                <select
                  value={rfcForm.changeType}
                  onChange={(e) => setRfcForm({ ...rfcForm, changeType: e.target.value })}
                >
                  <option value="CORE_BANKING">Core banking change</option>
                  <option value="DIGITAL_BANKING">Digital banking change</option>
                  <option value="SECURITY">Security change</option>
                  <option value="DATABASE">Database change</option>
                  <option value="NETWORK">Network change</option>
                  <option value="MAJOR">Major change</option>
                  <option value="EMERGENCY">Emergency change</option>
                </select>
              </label>
              <label>
                Priority
                <select
                  value={rfcForm.priority}
                  onChange={(e) => setRfcForm({ ...rfcForm, priority: e.target.value })}
                >
                  <option>LOW</option>
                  <option>MEDIUM</option>
                  <option>HIGH</option>
                  <option>CRITICAL</option>
                </select>
              </label>
              <label className="full">
                Title *
                <input
                  value={rfcForm.title}
                  onChange={(e) => setRfcForm({ ...rfcForm, title: e.target.value })}
                  placeholder="Upgrade FortiGate DMZ TLS inspection policy"
                />
              </label>
              <label className="full">
                Description *
                <input
                  value={rfcForm.description}
                  onChange={(e) => setRfcForm({ ...rfcForm, description: e.target.value })}
                  placeholder="Technical summary of change scope and target systems"
                />
              </label>
              <label>
                Business service
                <input
                  value={rfcForm.businessService}
                  onChange={(e) => setRfcForm({ ...rfcForm, businessService: e.target.value })}
                />
              </label>
              <label>
                Affected assets
                <input
                  value={rfcForm.affectedAssets}
                  onChange={(e) => setRfcForm({ ...rfcForm, affectedAssets: e.target.value })}
                />
              </label>
              <label className="full">
                Business justification
                <input
                  value={rfcForm.businessJustification}
                  onChange={(e) => setRfcForm({ ...rfcForm, businessJustification: e.target.value })}
                  placeholder="Compliance or operational resilience driver"
                />
              </label>
              <label>
                Implementation steps
                <input
                  value={rfcForm.implementationPlan}
                  onChange={(e) => setRfcForm({ ...rfcForm, implementationPlan: e.target.value })}
                  placeholder="Staged deployment sequence"
                />
              </label>
              <label>
                Test &amp; UAT plan
                <input
                  value={rfcForm.testPlan}
                  onChange={(e) => setRfcForm({ ...rfcForm, testPlan: e.target.value })}
                  placeholder="UAT smoke checks & telemetry validation"
                />
              </label>
              <label className="full">
                Rollback plan
                <input
                  value={rfcForm.rollbackPlan}
                  onChange={(e) => setRfcForm({ ...rfcForm, rollbackPlan: e.target.value })}
                  placeholder="Exact restoration steps if validation fails"
                />
              </label>
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowNewRfc(false)}>
                Cancel
              </button>
              <button className="btn-primary" disabled={busy} onClick={handleCreateRfc}>
                <Plus size={15} /> Create RFC
              </button>
            </div>
          </div>
        </div>
      )}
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
              <GitBranch size={16} /> Banking service dependency chain (Phase 11 CMDB)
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
                    <td>{a.criticality}</td>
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
            <button className="text-btn" onClick={() => onNavigate('RISK_DASH')}>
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
              <ShieldAlert size={16} /> Enterprise Vulnerability Register (Phase 12)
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
                    <small>{v.severity}</small>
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
              <FileWarning size={16} /> Problem &amp; Root Cause Management (Phase 13)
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
                <ShieldCheck size={16} /> Regulatory &amp; internal compliance frameworks (Phase 15)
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
                  <span className={`status-pill ${selectedFinding.status.toLowerCase()}`}>
                    {formatStatus(selectedFinding.status)}
                  </span>
                  <span className="cat-meta-text">
                    {selectedFinding.framework} · Severity {selectedFinding.severity}
                  </span>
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

export function IntegrationsAutomationView({
  data,
  onToggleAutomation,
  onRunAutomation,
  busyId,
}: {
  data: EnterpriseOverviewData;
  onToggleAutomation: (id: string) => void;
  onRunAutomation: (id: string) => void;
  busyId: string | null;
}) {
  const [dispatchSignal, setDispatchSignal] = useState(0);
  const [dispatchNotice, setDispatchNotice] = useState('');
  const [testingConnId, setTestingConnId] = useState<string | null>(null);

  const handleTestConnector = async (id: string) => {
    setTestingConnId(id);
    setDispatchNotice('');
    try {
      const res = await testIntegrationConnector(id);
      setDispatchNotice(
        `${res.connector.name}: ${res.delivery.status} (${res.delivery.lastError || `HTTP ${res.delivery.httpStatus || 200}`})`
      );
      setDispatchSignal((n) => n + 1);
    } catch (err: any) {
      setDispatchNotice(err?.message || 'Unable to test connector dispatch.');
    } finally {
      setTestingConnId(null);
    }
  };

  const connectedCount = useMemo(
    () => data.integrations.filter((i) => i.status === 'CONNECTED').length,
    [data.integrations]
  );
  const warningCount = useMemo(
    () => data.integrations.filter((i) => i.status !== 'CONNECTED').length,
    [data.integrations]
  );
  const activeRules = useMemo(
    () => data.automationRules.filter((r) => r.enabled).length,
    [data.automationRules]
  );
  const totalRuns = useMemo(
    () => data.automationRules.reduce((sum, r) => sum + r.executionsCount, 0),
    [data.automationRules]
  );

  return (
    <div className="cat-stack">
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon green">
            <CloudCog size={18} />
          </div>
          <div className="insight-label">Connected feeds</div>
          <div className="insight-value tabular-nums">
            {connectedCount}/{data.integrations.length}
          </div>
          <TrendIndicator
            changePct={calcPctDelta(connectedCount, 10)}
            higherIsBetter={true}
            period="vs last week"
          />
          <div className="insight-detail">SIEM, SOAR, IAM, CMDB &amp; PKI</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <AlertTriangle size={18} />
          </div>
          <div className="insight-label">Connectors with warnings</div>
          <div className="insight-value tabular-nums">{warningCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(warningCount, 3)}
            higherIsBetter={false}
            period="vs last week"
          />
          <div className="insight-detail">Certificate or webhook attention</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <Workflow size={18} />
          </div>
          <div className="insight-label">Active SOAR rules</div>
          <div className="insight-value tabular-nums">
            {activeRules}/{data.automationRules.length}
          </div>
          <TrendIndicator
            changePct={calcPctDelta(activeRules, 6)}
            higherIsBetter={true}
            period="vs last week"
          />
          <div className="insight-detail">Event-driven playbooks armed</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <Play size={18} />
          </div>
          <div className="insight-label">Automated executions</div>
          <div className="insight-value tabular-nums">{totalRuns}</div>
          <TrendIndicator
            changePct={calcPctDelta(totalRuns, 360)}
            higherIsBetter={true}
            period="vs last week"
          />
          <div className="insight-detail">Cross-module actions triggered</div>
        </div>
      </div>

      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <CloudCog size={16} /> Banking infrastructure connectors (Phase 16)
              </h3>
              <p>13 enterprise connectors across identity, SIEM/SOAR, scanners, CBS &amp; PKI</p>
            </div>
          </div>
          <div className="compact-list">
            {dispatchNotice && (
              <div className="notice" style={{ marginBottom: 8 }}>
                <CheckCircle2 size={14} /> {dispatchNotice}
              </div>
            )}
            {data.integrations.map((intg) => (
              <div className="compact-row static" key={intg.id}>
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key">{intg.category}</span>
                    <b>{intg.name}</b>
                  </div>
                  <div className="cat-meta-text">
                    {intg.purpose} · {intg.protocol} · Synced {intg.lastSync}
                  </div>
                </div>
                <div className="row-actions">
                  <span
                    className={`status-pill ${
                      intg.status === 'CONNECTED' ? 'approved' : 'pending'
                    }`}
                  >
                    {intg.status.toLowerCase()}
                  </span>
                  <button
                    type="button"
                    className="btn-inline"
                    disabled={testingConnId === intg.id}
                    onClick={() => handleTestConnector(intg.id)}
                  >
                    Test Dispatch
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Workflow size={16} /> Event-driven security &amp; ITSM automations
              </h3>
              <p>Automated cross-module orchestration rules</p>
            </div>
          </div>
          <div className="compact-list">
            {data.automationRules.map((rule) => (
              <div className="failed-item" key={rule.id}>
                <div className="failed-top">
                  <div>
                    <span className="record-key tabular-nums">
                      {rule.id} · {rule.executionsCount} runs · Last {rule.lastTriggered}
                    </span>
                    <b>{rule.trigger}</b>
                  </div>
                  <div className="row-actions">
                    <button
                      className="btn-inline"
                      disabled={busyId === rule.id}
                      onClick={() => onToggleAutomation(rule.id)}
                    >
                      {rule.enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      className="btn-inline primary"
                      disabled={busyId === rule.id || !rule.enabled}
                      onClick={() => onRunAutomation(rule.id)}
                    >
                      <Play size={11} /> Test
                    </button>
                  </div>
                </div>
                <p className="failed-detail">{rule.action}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <ConnectorDeliveryWorkersPanel refreshSignal={dispatchSignal} />

      <section className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <div>
            <h3>
              <ShieldAlert size={16} /> Shared SLA &amp; Escalation Ladder (BESPM Section 20)
            </h3>
            <p>Unified 5-level automated breach escalation chain across all 10 BITSCOM security &amp; IT modules</p>
          </div>
          <span className="data-tag">5 ESCALATION TIERS</span>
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
              <Users size={16} /> Banking RBAC Roles &amp; Segregation of Duties (Phase 03)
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
                <span
                  className={`status-pill ${
                    cert.status === 'VALID' ? 'approved' : 'open'
                  }`}
                >
                  {formatStatus(cert.status)}
                </span>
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

