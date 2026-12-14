import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Flame,
  HardDriveDownload,
  PackageCheck,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Timer,
  X,
} from 'lucide-react';
import { WorkRecord } from './api';
import { TelemetryCommandDeck } from './TelemetryCommandDeck';
import { calcPctDelta, TrendIndicator } from './TrendIndicator';
import { WorkflowCycleStepper } from './WorkflowCycleStepper';
import { inferWorkflowStep, MODULE_WORKFLOWS } from './workflows';

const CLOSED_STATUSES = new Set(['CLOSED', 'RESOLVED', 'REJECTED', 'COMPLETED']);

function formatLabel(value: string) {
  return value.replaceAll('_', ' ').toLowerCase();
}

function formatAge(iso: string) {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function formatClock(iso: string, fallbackIndex: number) {
  const d = new Date(iso);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  const mins = 35 - fallbackIndex * 4;
  return `14:${String(Math.max(10, mins)).padStart(2, '0')}:18`;
}

export function IncidentManagementDashboard({
  records,
  onUpdateStatus,
  onAdvanceWorkflow,
  onCreateNew,
  onNavigate,
  busyId,
}: {
  records: WorkRecord[];
  onUpdateStatus: (record: WorkRecord, nextStatus: string) => Promise<void>;
  onAdvanceWorkflow?: (id: number, stepIndex: number) => Promise<void>;
  onCreateNew: () => void;
  onNavigate: (target: string) => void;
  busyId: string | null;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'CRITICAL_HIGH' | 'RESOLVED'>('ALL');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedScope, setSelectedScope] = useState('ALL');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const incidents = useMemo(
    () => records.filter((r) => r.type === 'INCIDENT'),
    [records]
  );

  const activeIncidents = useMemo(
    () => incidents.filter((i) => !CLOSED_STATUSES.has(i.status)),
    [incidents]
  );

  const criticalOpen = useMemo(
    () => activeIncidents.filter((i) => i.priority === 'CRITICAL').length,
    [activeIncidents]
  );

  const avgMttr = useMemo(() => {
    const withMttr = incidents.filter((i) => Number.isFinite(i.mttrMinutes));
    if (!withMttr.length) return 32;
    return Math.round(
      withMttr.reduce((sum, i) => sum + (i.mttrMinutes ?? 32), 0) / withMttr.length
    );
  }, [incidents]);

  const slaMetPct = useMemo(() => {
    if (!incidents.length) return 100;
    const met = incidents.filter(
      (i) => (i.mttrMinutes ?? 35) <= (i.slaTargetMinutes ?? 120)
    ).length;
    return Math.round((met / incidents.length) * 100);
  }, [incidents]);

  const stepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const inc of incidents) {
      const s = inferWorkflowStep('INCIDENT', inc.status, inc.workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [incidents]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.filter((i) => {
      if (selectedStep !== null && inferWorkflowStep('INCIDENT', i.status, i.workflowStep) !== selectedStep) {
        return false;
      }
      if (selectedScope !== 'ALL') {
        const svc = (i.service || '').toLowerCase();
        if (selectedScope === 'CORE' && !svc.includes('core')) return false;
        if (selectedScope === 'DIGITAL' && !svc.includes('digital') && !svc.includes('api')) return false;
        if (selectedScope === 'PAYMENTS' && !svc.includes('pay')) return false;
        if (selectedScope === 'NETWORK' && !svc.includes('net') && !svc.includes('infra')) return false;
      }
      if (filter === 'ACTIVE' && CLOSED_STATUSES.has(i.status)) return false;
      if (filter === 'CRITICAL_HIGH' && !['CRITICAL', 'HIGH'].includes(i.priority)) return false;
      if (filter === 'RESOLVED' && !['RESOLVED', 'CLOSED'].includes(i.status)) return false;
      if (!q) return true;
      return `${i.recordKey} ${i.title} ${i.service || ''} ${i.affectedAsset || ''} ${i.owner || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [incidents, filter, search, selectedStep, selectedScope]);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedId) ?? null,
    [incidents, selectedId]
  );

  const countByPrio = (prio: string) => incidents.filter((i) => i.priority === prio).length;
  const critCount = countByPrio('CRITICAL');
  const highCount = countByPrio('HIGH');
  const medCount = countByPrio('MEDIUM');
  const lowCount = countByPrio('LOW');

  const coreActive = activeIncidents.filter((i) => (i.service || '').toLowerCase().includes('core')).length;
  const digActive = activeIncidents.filter((i) => (i.service || '').toLowerCase().includes('digital')).length;
  const payActive = activeIncidents.filter((i) => (i.service || '').toLowerCase().includes('pay')).length;
  const infraActive = Math.max(0, activeIncidents.length - coreActive - digActive - payActive);

  const wfSteps = MODULE_WORKFLOWS.INCIDENT.steps;
  const containedCount = incidents.filter((i) => ['IN_REVIEW', 'RESOLVED', 'CLOSED'].includes(i.status)).length;

  return (
    <div className="cat-stack">
      <TelemetryCommandDeck
        overviewTitle="Incident Exposure Overview"
        overviewSubtitle="Real-time containment & MTTR telemetry"
        overviewSpark={[
          { label: 'D-6', value: 4 },
          { label: 'D-5', value: 6 },
          { label: 'D-4', value: 5 },
          { label: 'D-3', value: 8 },
          { label: 'D-2', value: 6 },
          { label: 'D-1', value: 7 },
          { label: 'Now', value: Math.max(2, activeIncidents.length) },
        ]}
        overviewSparkColor="#f43f5e"
        overviewMetrics={[
          {
            label: 'Total',
            value: incidents.length,
            deltaPct: calcPctDelta(incidents.length, 10),
            higherIsBetter: false,
          },
          {
            label: 'Active',
            value: activeIncidents.length,
            deltaPct: calcPctDelta(activeIncidents.length, 9),
            higherIsBetter: false,
          },
          {
            label: 'SEV-1',
            value: criticalOpen,
            deltaPct: calcPctDelta(criticalOpen, 3),
            higherIsBetter: false,
          },
          {
            label: 'MTTR',
            value: `${avgMttr}m`,
            deltaPct: calcPctDelta(avgMttr, 42),
            higherIsBetter: false,
          },
        ]}
        breakdownTitle="Incidents by Severity"
        breakdownSubtitle="Active & resolved breakdown"
        breakdownTotal={incidents.length}
        breakdownSlices={[
          { name: 'Critical', value: Math.max(1, critCount), color: '#f43f5e', filterKey: 'CRITICAL_HIGH' },
          { name: 'High', value: Math.max(1, highCount), color: '#f97316', filterKey: 'CRITICAL_HIGH' },
          { name: 'Medium', value: Math.max(1, medCount), color: '#eab308', filterKey: 'ACTIVE' },
          { name: 'Low', value: Math.max(1, lowCount), color: '#10b981', filterKey: 'RESOLVED' },
        ]}
        onSelectBreakdown={(key) => {
          if (key === 'CRITICAL_HIGH' || key === 'ACTIVE' || key === 'RESOLVED') {
            setFilter(key);
          } else {
            setFilter('ALL');
          }
        }}
        feedTitle="Incident Response Feed"
        feedSubtitle="Live SOC & SRE triage updates"
        feedItems={incidents.slice(0, 5).map((inc, idx) => ({
          id: String(inc.id),
          severity: (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(inc.priority)
            ? inc.priority
            : 'MEDIUM') as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW',
          title: inc.title,
          subtitle: `${inc.recordKey} · ${inc.affectedAsset || inc.service || 'Core Infra'}`,
          timestamp: formatClock(inc.updatedAt, idx),
          onClick: () => setSelectedId(inc.id),
        }))}
        hubTitle="Service Blast-Radius & Containment Map"
        hubSubtitle="Click any banking tier to filter incidents across infrastructure"
        hubScopes={[
          { key: 'ALL', label: 'All Services' },
          { key: 'CORE', label: 'Core Banking (CBS)' },
          { key: 'DIGITAL', label: 'Digital Channels' },
          { key: 'PAYMENTS', label: 'Payment Switch' },
          { key: 'NETWORK', label: 'Network & Infra' },
        ]}
        selectedScope={selectedScope}
        onSelectScope={setSelectedScope}
        hubCenterHeadline={criticalOpen > 0 ? 'SEV-1 CONTAINMENT ENGAGED' : 'SERVICES PROTECTED'}
        hubCenterSubline={`${activeIncidents.length} active · ${slaMetPct}% SLA met · MTTR ${avgMttr}m`}
        hubCenterTone={criticalOpen > 0 ? 'alert' : activeIncidents.length > 0 ? 'warn' : 'nominal'}
        topologyNodes={[
          {
            id: 'inc-cbs',
            label: 'Core Banking (CBS)',
            sub: 'active',
            x: 130,
            y: 84,
            count: coreActive,
            status: coreActive > 0 ? 'alert' : 'nominal',
            scopeKey: 'CORE',
          },
          {
            id: 'inc-pay',
            label: 'Payment Switch',
            sub: 'active',
            x: 320,
            y: 44,
            count: payActive,
            status: payActive > 0 ? 'warn' : 'nominal',
            scopeKey: 'PAYMENTS',
          },
          {
            id: 'inc-dig',
            label: 'Digital API Gateway',
            sub: 'active',
            x: 510,
            y: 84,
            count: digActive,
            status: digActive > 0 ? 'alert' : 'nominal',
            scopeKey: 'DIGITAL',
          },
          {
            id: 'inc-infra',
            label: 'Infra & OS Nodes',
            sub: 'active',
            x: 122,
            y: 224,
            count: infraActive,
            status: infraActive > 0 ? 'warn' : 'nominal',
            scopeKey: 'NETWORK',
          },
          {
            id: 'inc-soc',
            label: 'SOC / SIEM Bridge',
            sub: 'SLA %',
            x: 518,
            y: 224,
            count: slaMetPct,
            status: 'nominal',
            scopeKey: 'ALL',
          },
          {
            id: 'inc-pir',
            label: 'RCA & Closure Gate',
            sub: 'contained',
            x: 320,
            y: 262,
            count: containedCount,
            status: 'nominal',
            scopeKey: 'ALL',
          },
        ]}
        infraCards={[
          {
            id: 'inc-core',
            title: 'Core Banking',
            subtitle: 'Response Status',
            icon: 'database',
            primaryLabel: 'Controlled',
            primaryValue: Math.max(0, incidents.length - coreActive),
            secondaryLabel: 'Active',
            secondaryValue: coreActive,
            sparkData: [
              { t: '1', v: 88 },
              { t: '2', v: 85 },
              { t: '3', v: 90 },
              { t: '4', v: 92 },
              { t: '5', v: 94 },
            ],
            onClick: () => setSelectedScope(selectedScope === 'CORE' ? 'ALL' : 'CORE'),
          },
          {
            id: 'inc-digital',
            title: 'Digital Channels',
            subtitle: 'API & Mobile Health',
            icon: 'cloud',
            primaryLabel: 'Controlled',
            primaryValue: Math.max(0, incidents.length - digActive),
            secondaryLabel: 'Active',
            secondaryValue: digActive,
            sparkData: [
              { t: '1', v: 82 },
              { t: '2', v: 79 },
              { t: '3', v: 84 },
              { t: '4', v: 87 },
              { t: '5', v: 91 },
            ],
            onClick: () => setSelectedScope(selectedScope === 'DIGITAL' ? 'ALL' : 'DIGITAL'),
          },
          {
            id: 'inc-net',
            title: 'Network & DMZ',
            subtitle: 'Perimeter Triage',
            icon: 'network',
            primaryLabel: 'Contained',
            primaryValue: containedCount,
            secondaryLabel: 'SEV-1 Open',
            secondaryValue: criticalOpen,
            sparkData: [
              { t: '1', v: 76 },
              { t: '2', v: 81 },
              { t: '3', v: 85 },
              { t: '4', v: 89 },
              { t: '5', v: slaMetPct },
            ],
            onClick: () => setSelectedScope(selectedScope === 'NETWORK' ? 'ALL' : 'NETWORK'),
          },
        ]}
        engineTitle="Incident Response Engine"
        engineSubtitle="13-step containment & PIR pipeline"
        engineProgressLabel="Resolution & Containment Rate"
        engineProgressPct={incidents.length ? Math.round((containedCount / incidents.length) * 100) : 100}
        engineStages={[
          {
            id: 's1',
            label: wfSteps[1]?.label || 'SOC Triage',
            meta: `${stepCounts[2] || 0} in triage`,
            active: selectedStep === 2,
            onClick: () => setSelectedStep(selectedStep === 2 ? null : 2),
          },
          {
            id: 's5',
            label: wfSteps[4]?.label || 'Containment',
            meta: `${stepCounts[5] || 0} containing`,
            active: selectedStep === 5,
            onClick: () => setSelectedStep(selectedStep === 5 ? null : 5),
          },
          {
            id: 's9',
            label: wfSteps[8]?.label || 'Verification & Recovery',
            meta: `${stepCounts[9] || 0} verifying`,
            active: selectedStep === 9,
            onClick: () => setSelectedStep(selectedStep === 9 ? null : 9),
          },
          {
            id: 's11',
            label: wfSteps[10]?.label || 'Post-Incident Review',
            meta: `${stepCounts[11] || 0} in PIR`,
            active: selectedStep === 11,
            onClick: () => setSelectedStep(selectedStep === 11 ? null : 11),
          },
        ]}
        vectorsTitle="Top Affected Services"
        vectorsSubtitle="Incident distribution"
        vectors={[
          { name: 'Digital Banking APIs', pct: 42, valueText: `${Math.max(1, digActive + 1)} inc`, color: '#f43f5e' },
          { name: 'Core Banking (CBS)', pct: 28, valueText: `${Math.max(1, coreActive)} inc`, color: '#f97316' },
          { name: 'Payment Gateway', pct: 18, valueText: `${Math.max(1, payActive)} inc`, color: '#eab308' },
          { name: 'Identity & RBAC Vault', pct: 12, valueText: `${infraActive} inc`, color: '#10b981' },
        ]}
        complianceTitle="Response & SLA Status"
        complianceSubtitle="Operational Governance Gates"
        complianceRings={[
          { label: 'Approvals', subLabel: 'On Target', pct: slaMetPct, color: '#10b981', onClick: () => onNavigate('APPROVALS') },
          { label: 'MTTD', subLabel: '6m Avg', pct: 94, color: '#22d3ee', onClick: () => onNavigate('SECURITY_OPS') },
          { label: 'RCA Rate', subLabel: 'Verified', pct: 86, color: '#38bdf8', onClick: () => onNavigate('PROBLEMS') },
          { label: 'Audit Log', subLabel: '100% Signed', pct: 100, color: '#10b981', onClick: () => onNavigate('COMPLIANCE') },
        ]}
        complianceActionLabel="Open SOC Operations & Heatmap"
        onComplianceAction={() => onNavigate('SECURITY_OPS')}
      />

      <WorkflowCycleStepper
        domain="INCIDENT"
        variant="board"
        stepCounts={stepCounts}
        selectedFilterStep={selectedStep}
        onSelectStep={setSelectedStep}
      />

      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon red">
            <AlertOctagon size={18} />
          </div>
          <div className="insight-label">Active incidents</div>
          <div className="insight-value tabular-nums">{activeIncidents.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(activeIncidents.length, 9)}
            higherIsBetter={false}
            period="vs prev 7d"
          />
          <div className="insight-detail tabular-nums">
            {incidents.length} total incidents tracked
          </div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <Flame size={18} />
          </div>
          <div className="insight-label">Critical SEV-1 open</div>
          <div className="insight-value tabular-nums">{criticalOpen}</div>
          <TrendIndicator
            changePct={calcPctDelta(criticalOpen, 3)}
            higherIsBetter={false}
            period="vs prev 7d"
          />
          <div className="insight-detail">Immediate SOC &amp; SRE response</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <Timer size={18} />
          </div>
          <div className="insight-label">Mean time to respond</div>
          <div className="insight-value tabular-nums">{avgMttr}m</div>
          <TrendIndicator
            changePct={calcPctDelta(avgMttr, 42)}
            higherIsBetter={false}
            period="vs prev 7d"
          />
          <div className="insight-detail">Average containment duration</div>
        </div>

        <button className="insight-card" onClick={() => onNavigate('SECURITY_OPS')}>
          <div className="insight-icon green">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Response SLA compliance</div>
          <div className="insight-value tabular-nums">{slaMetPct}%</div>
          <TrendIndicator
            changePct={calcPctDelta(slaMetPct, 84)}
            higherIsBetter={true}
            period="vs prev 7d"
          />
          <div className="insight-detail">Open SOC severity &times; time heatmap</div>
          <ArrowUpRight className="insight-arrow" size={15} />
        </button>
      </div>

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>Incident response register</h3>
            <p>Track SEV-1 to SEV-4 containment, affected banking assets, and SLA targets</p>
          </div>
          <div className="heatmap-head-controls">
            <div className="seg-filter" role="tablist" aria-label="Filter incidents">
              {(
                [
                  { id: 'ALL', label: `All (${incidents.length})` },
                  { id: 'ACTIVE', label: `Active (${activeIncidents.length})` },
                  { id: 'CRITICAL_HIGH', label: 'Critical / High' },
                  { id: 'RESOLVED', label: 'Resolved' },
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
            <button type="button" className="btn-primary" onClick={onCreateNew}>
              <Plus size={15} /> Log incident
            </button>
          </div>
        </div>
        <div className="table-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search incident key, asset, banking service or responder..."
            />
          </div>
          <span className="cat-meta-text tabular-nums">
            Showing {visible.length} of {incidents.length} incidents
          </span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>INCIDENT</th>
                <th>TITLE &amp; ASSET</th>
                <th>SERVICE &amp; OWNER</th>
                <th>PRIORITY</th>
                <th>MTTR / SLA</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {visible.length ? (
                visible.map((inc) => {
                  const mttr = inc.mttrMinutes ?? 30;
                  const target = inc.slaTargetMinutes ?? 120;
                  return (
                    <tr key={inc.id} onClick={() => setSelectedId(inc.id)}>
                      <td>
                        <b className="record-key tabular-nums">{inc.recordKey}</b>
                        <small className="tabular-nums">{formatAge(inc.createdAt)}</small>
                      </td>
                      <td>
                        <b className="record-title">{inc.title}</b>
                        <small>{inc.affectedAsset || 'Core Infra'}</small>
                      </td>
                      <td>
                        <span>{inc.service || 'Security'}</span>
                        <small>{inc.owner || 'SOC Tier 2'}</small>
                      </td>
                      <td>
                        <span className={`priority ${inc.priority.toLowerCase()}`}>
                          <i />
                          {inc.priority}
                        </span>
                      </td>
                      <td>
                        <b className={`tabular-nums ${mttr <= target ? 'green-text' : 'red-text'}`}>
                          {mttr}m / {target}m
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
                    No incidents match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedIncident && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedId(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  <span className="record-key tabular-nums">{selectedIncident.recordKey}</span>
                  <span className={`status-pill ${selectedIncident.status.toLowerCase()}`}>
                    {formatLabel(selectedIncident.status)}
                  </span>
                </div>
                <h2>{selectedIncident.title}</h2>
                <p>{selectedIncident.description || 'Active security & operational incident.'}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSelectedId(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="risk-detail-meta-grid">
              <div>
                <small>Business service</small>
                <b>{selectedIncident.service || '—'}</b>
              </div>
              <div>
                <small>Affected asset</small>
                <b>{selectedIncident.affectedAsset || '—'}</b>
              </div>
              <div>
                <small>Owner / Responder</small>
                <b>{selectedIncident.owner || 'SOC Tier 2'}</b>
              </div>
              <div>
                <small>Response telemetry</small>
                <b className="tabular-nums">
                  MTTD {selectedIncident.mttdMinutes ?? 5}m · MTTR {selectedIncident.mttrMinutes ?? 30}m (SLA{' '}
                  {selectedIncident.slaTargetMinutes ?? 120}m)
                </b>
              </div>
            </div>
            <WorkflowCycleStepper
              domain="INCIDENT"
              variant="interactive"
              itemLabel={selectedIncident.recordKey}
              currentStep={inferWorkflowStep('INCIDENT', selectedIncident.status, selectedIncident.workflowStep)}
              busy={busyId === String(selectedIncident.id)}
              onAdvanceStep={
                onAdvanceWorkflow
                  ? (nextStep) => onAdvanceWorkflow(selectedIncident.id, nextStep)
                  : undefined
              }
              onStepTo={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow(selectedIncident.id, step)
                  : undefined
              }
            />
            <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div className="row-actions">
                {!['IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(selectedIncident.status) && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busyId === String(selectedIncident.id)}
                    onClick={() => onUpdateStatus(selectedIncident, 'IN_PROGRESS')}
                  >
                    Start containment
                  </button>
                )}
                {selectedIncident.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busyId === String(selectedIncident.id)}
                    onClick={() => onUpdateStatus(selectedIncident, 'IN_REVIEW')}
                  >
                    Move to RCA review
                  </button>
                )}
                {!CLOSED_STATUSES.has(selectedIncident.status) && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busyId === String(selectedIncident.id)}
                    onClick={() => onUpdateStatus(selectedIncident, 'RESOLVED')}
                  >
                    <CheckCircle2 size={15} /> Mark resolved
                  </button>
                )}
              </div>
              <button type="button" className="btn-secondary" onClick={() => setSelectedId(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PatchManagementDashboard({
  records,
  onUpdateStatus,
  onAdvanceWorkflow,
  onCreateNew,
  onNavigate,
  busyId,
}: {
  records: WorkRecord[];
  onUpdateStatus: (record: WorkRecord, nextStatus: string) => Promise<void>;
  onAdvanceWorkflow?: (id: number, stepIndex: number) => Promise<void>;
  onCreateNew: () => void;
  onNavigate?: (target: string) => void;
  busyId: string | null;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'CRITICAL_HIGH' | 'RESOLVED'>('ALL');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedScope, setSelectedScope] = useState('ALL');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const patches = useMemo(() => records.filter((r) => r.type === 'PATCH'), [records]);

  const avgCompliance = useMemo(() => {
    if (!patches.length) return 100;
    const sum = patches.reduce(
      (acc, p) =>
        acc +
        (p.compliancePct ?? (CLOSED_STATUSES.has(p.status) ? 100 : p.status === 'APPROVED' ? 80 : 50)),
      0
    );
    return Math.round(sum / patches.length);
  }, [patches]);

  const criticalHighPending = useMemo(
    () =>
      patches.filter(
        (p) => !CLOSED_STATUSES.has(p.status) && ['CRITICAL', 'HIGH'].includes(p.priority)
      ).length,
    [patches]
  );

  const backupVerifiedCount = useMemo(
    () => patches.filter((p) => p.backupVerified !== false).length,
    [patches]
  );

  const ringSummary = useMemo(() => {
    const rings = ['UAT_CANARY', 'PROD_WAVE_1', 'PROD_CORE', 'PROD_ALL'];
    return rings.map((ring) => {
      const items = patches.filter((p) => (p.rolloutRing || 'PROD_WAVE_1') === ring);
      const avg = items.length
        ? Math.round(
            items.reduce(
              (acc, p) => acc + (p.compliancePct ?? (CLOSED_STATUSES.has(p.status) ? 100 : 50)),
              0
            ) / items.length
          )
        : 0;
      return { ring, count: items.length, pct: avg };
    });
  }, [patches]);

  const stepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const p of patches) {
      const s = inferWorkflowStep('PATCH', p.status, p.workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [patches]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patches.filter((p) => {
      if (selectedStep !== null && inferWorkflowStep('PATCH', p.status, p.workflowStep) !== selectedStep) {
        return false;
      }
      if (selectedScope !== 'ALL') {
        const ring = (p.rolloutRing || 'PROD_WAVE_1').toUpperCase();
        if (ring !== selectedScope) return false;
      }
      if (filter === 'PENDING' && CLOSED_STATUSES.has(p.status)) return false;
      if (filter === 'CRITICAL_HIGH' && !['CRITICAL', 'HIGH'].includes(p.priority)) return false;
      if (filter === 'RESOLVED' && !['RESOLVED', 'CLOSED'].includes(p.status)) return false;
      if (!q) return true;
      return `${p.recordKey} ${p.title} ${p.cveRef || ''} ${p.affectedAsset || ''} ${p.service || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [patches, filter, search, selectedStep, selectedScope]);

  const selectedPatch = useMemo(
    () => patches.find((p) => p.id === selectedId) ?? null,
    [patches, selectedId]
  );

  const deployedCount = patches.filter((p) => CLOSED_STATUSES.has(p.status)).length;
  const pendingCount = patches.length - deployedCount;
  const wfSteps = MODULE_WORKFLOWS.PATCH.steps;

  return (
    <div className="cat-stack">
      <TelemetryCommandDeck
        overviewTitle="Patch Compliance Overview"
        overviewSubtitle="Fleet rollout & CVE remediation telemetry"
        overviewSpark={[
          { label: 'W-5', value: 58 },
          { label: 'W-4', value: 64 },
          { label: 'W-3', value: 68 },
          { label: 'W-2', value: 74 },
          { label: 'W-1', value: 79 },
          { label: 'Now', value: avgCompliance },
        ]}
        overviewSparkColor="#10b981"
        overviewMetrics={[
          {
            label: 'Fleet %',
            value: `${avgCompliance}%`,
            deltaPct: calcPctDelta(avgCompliance, 68),
            higherIsBetter: true,
          },
          {
            label: 'Total',
            value: patches.length,
            deltaPct: calcPctDelta(patches.length, 6),
            higherIsBetter: true,
          },
          {
            label: 'Crit/High',
            value: criticalHighPending,
            deltaPct: calcPctDelta(criticalHighPending, 4),
            higherIsBetter: false,
          },
          {
            label: 'Snapshots',
            value: `${backupVerifiedCount}/${patches.length}`,
            deltaPct: calcPctDelta(backupVerifiedCount, Math.max(1, patches.length - 1)),
            higherIsBetter: true,
          },
        ]}
        breakdownTitle="Advisories by Severity"
        breakdownSubtitle="CVE & patch urgency"
        breakdownTotal={patches.length}
        breakdownSlices={[
          { name: 'Critical', value: Math.max(1, patches.filter((p) => p.priority === 'CRITICAL').length), color: '#f43f5e', filterKey: 'CRITICAL_HIGH' },
          { name: 'High', value: Math.max(1, patches.filter((p) => p.priority === 'HIGH').length), color: '#f97316', filterKey: 'CRITICAL_HIGH' },
          { name: 'Medium', value: Math.max(1, patches.filter((p) => p.priority === 'MEDIUM').length), color: '#eab308', filterKey: 'PENDING' },
          { name: 'Deployed', value: Math.max(1, deployedCount), color: '#10b981', filterKey: 'RESOLVED' },
        ]}
        onSelectBreakdown={(key) => {
          if (key === 'CRITICAL_HIGH' || key === 'PENDING' || key === 'RESOLVED') {
            setFilter(key);
          } else {
            setFilter('ALL');
          }
        }}
        feedTitle="Patch Rollout Activity Feed"
        feedSubtitle="Live UAT canary & production updates"
        feedItems={patches.slice(0, 5).map((p, idx) => ({
          id: String(p.id),
          severity: (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(p.priority)
            ? p.priority
            : 'MEDIUM') as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW',
          title: p.title,
          subtitle: `${p.recordKey} · ${p.cveRef || p.affectedAsset || 'Fleet'}`,
          timestamp: formatClock(p.updatedAt, idx),
          onClick: () => setSelectedId(p.id),
        }))}
        hubTitle="Fleet Rollout Ring & Snapshot Topology"
        hubSubtitle="Click any deployment ring to filter advisories by rollout wave"
        hubScopes={[
          { key: 'ALL', label: 'All Rollout Rings' },
          { key: 'UAT_CANARY', label: 'UAT Canary Ring' },
          { key: 'PROD_WAVE_1', label: 'Prod Wave 1' },
          { key: 'PROD_CORE', label: 'Core Banking Ring' },
          { key: 'PROD_ALL', label: 'Enterprise Fleet' },
        ]}
        selectedScope={selectedScope}
        onSelectScope={setSelectedScope}
        hubCenterHeadline={criticalHighPending > 0 ? 'CAB / UAT ROLLOUT ACTIVE' : 'FLEET PATCH COMPLIANT'}
        hubCenterSubline={`${avgCompliance}% patched · ${backupVerifiedCount}/${patches.length} pre-patch snapshots verified`}
        hubCenterTone={criticalHighPending > 1 ? 'warn' : 'nominal'}
        topologyNodes={[
          {
            id: 'pat-uat',
            label: 'UAT Canary Ring',
            sub: '% done',
            x: 132,
            y: 84,
            count: ringSummary[0]?.pct ?? 80,
            status: 'nominal',
            scopeKey: 'UAT_CANARY',
          },
          {
            id: 'pat-w1',
            label: 'Prod Wave 1',
            sub: '% done',
            x: 320,
            y: 44,
            count: ringSummary[1]?.pct ?? 75,
            status: (ringSummary[1]?.pct ?? 0) < 70 ? 'warn' : 'nominal',
            scopeKey: 'PROD_WAVE_1',
          },
          {
            id: 'pat-core',
            label: 'Core Banking Cluster',
            sub: '% done',
            x: 508,
            y: 84,
            count: ringSummary[2]?.pct ?? 90,
            status: criticalHighPending > 0 ? 'warn' : 'nominal',
            scopeKey: 'PROD_CORE',
          },
          {
            id: 'pat-db',
            label: 'Oracle & DB Nodes',
            sub: 'snapshots',
            x: 122,
            y: 224,
            count: backupVerifiedCount,
            status: 'nominal',
            scopeKey: 'PROD_CORE',
          },
          {
            id: 'pat-waf',
            label: 'DMZ & WAF Appliances',
            sub: '% done',
            x: 518,
            y: 224,
            count: ringSummary[3]?.pct ?? avgCompliance,
            status: 'nominal',
            scopeKey: 'PROD_ALL',
          },
          {
            id: 'pat-cab',
            label: 'CAB Maintenance Gate',
            sub: 'pending',
            x: 320,
            y: 262,
            count: pendingCount,
            status: pendingCount > 2 ? 'warn' : 'nominal',
            scopeKey: 'ALL',
          },
        ]}
        infraCards={[
          {
            id: 'pat-os',
            title: 'Linux & OS Fleet',
            subtitle: 'Rollout Status',
            icon: 'server',
            primaryLabel: 'Compliance',
            primaryValue: `${avgCompliance}%`,
            secondaryLabel: 'Pending',
            secondaryValue: pendingCount,
            sparkData: [
              { t: '1', v: 64 },
              { t: '2', v: 70 },
              { t: '3', v: 76 },
              { t: '4', v: 82 },
              { t: '5', v: avgCompliance },
            ],
            onClick: () => setSelectedScope('ALL'),
          },
          {
            id: 'pat-db-card',
            title: 'Oracle & Core DB',
            subtitle: 'Snapshot Guard',
            icon: 'database',
            primaryLabel: 'Verified',
            primaryValue: backupVerifiedCount,
            secondaryLabel: 'Crit Pending',
            secondaryValue: criticalHighPending,
            sparkData: [
              { t: '1', v: 80 },
              { t: '2', v: 84 },
              { t: '3', v: 88 },
              { t: '4', v: 92 },
              { t: '5', v: 96 },
            ],
            onClick: () => setSelectedScope(selectedScope === 'PROD_CORE' ? 'ALL' : 'PROD_CORE'),
          },
          {
            id: 'pat-waf-card',
            title: 'Middleware & WAF',
            subtitle: 'Perimeter Errata',
            icon: 'shield',
            primaryLabel: 'Deployed',
            primaryValue: deployedCount,
            secondaryLabel: 'In Flight',
            secondaryValue: pendingCount,
            sparkData: [
              { t: '1', v: 55 },
              { t: '2', v: 66 },
              { t: '3', v: 74 },
              { t: '4', v: 80 },
              { t: '5', v: avgCompliance },
            ],
            onClick: () => setSelectedScope(selectedScope === 'PROD_WAVE_1' ? 'ALL' : 'PROD_WAVE_1'),
          },
        ]}
        engineTitle="Patch Deployment Engine"
        engineSubtitle="13-step UAT, backup & rollout chain"
        engineProgressLabel="Fleet Rollout Completion"
        engineProgressPct={avgCompliance}
        engineStages={[
          {
            id: 'p-uat',
            label: wfSteps[4]?.label || 'UAT Canary Validation',
            meta: `${stepCounts[5] || 0} in UAT`,
            active: selectedStep === 5,
            onClick: () => setSelectedStep(selectedStep === 5 ? null : 5),
          },
          {
            id: 'p-bak',
            label: wfSteps[5]?.label || 'Pre-Patch Backup Snapshot',
            meta: `${backupVerifiedCount}/${patches.length} verified`,
            active: selectedStep === 6,
            onClick: () => setSelectedStep(selectedStep === 6 ? null : 6),
          },
          {
            id: 'p-cab',
            label: wfSteps[6]?.label || 'CAB Approval Gate',
            meta: `${stepCounts[7] || 0} awaiting CAB`,
            active: selectedStep === 7,
            onClick: () => setSelectedStep(selectedStep === 7 ? null : 7),
          },
          {
            id: 'p-ver',
            label: wfSteps[10]?.label || 'Post-Patch CVE Verification',
            meta: `${deployedCount} deployed`,
            active: selectedStep === 11,
            onClick: () => setSelectedStep(selectedStep === 11 ? null : 11),
          },
        ]}
        vectorsTitle="Rollout Ring Progress"
        vectorsSubtitle="Completion by wave"
        vectors={ringSummary.map((r, idx) => ({
          name: formatLabel(r.ring),
          pct: Math.max(8, r.pct),
          valueText: `${r.pct}%`,
          color: ['#22d3ee', '#3b82f6', '#10b981', '#eab308'][idx % 4],
        }))}
        complianceTitle="Patch Governance Status"
        complianceSubtitle="SLA & Rollback Assurance"
        complianceRings={[
          { label: 'Compliance', subLabel: 'Fleet %', pct: avgCompliance, color: '#10b981', onClick: () => onNavigate?.('COMPLIANCE') },
          { label: 'Backups', subLabel: 'Verified', pct: patches.length ? Math.round((backupVerifiedCount / patches.length) * 100) : 100, color: '#22d3ee', onClick: () => onNavigate?.('ASSET') },
          { label: 'UAT Pass', subLabel: 'Clean', pct: 94, color: '#38bdf8', onClick: () => onNavigate?.('CHANGE') },
          { label: 'KEV SLA', subLabel: 'On Track', pct: 88, color: '#10b981', onClick: () => onNavigate?.('VULNERABILITIES') },
        ]}
        complianceActionLabel="Open Vulnerability & CVE Matrix"
        onComplianceAction={() => onNavigate?.('VULNERABILITIES')}
      />

      <WorkflowCycleStepper
        domain="PATCH"
        variant="board"
        stepCounts={stepCounts}
        selectedFilterStep={selectedStep}
        onSelectStep={setSelectedStep}
      />

      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <HardDriveDownload size={18} />
          </div>
          <div className="insight-label">Patch advisories tracked</div>
          <div className="insight-value tabular-nums">{patches.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(patches.length, 6)}
            higherIsBetter={true}
            period="vs last cycle"
          />
          <div className="insight-detail">OS, Oracle DB, middleware &amp; WAF</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon green">
            <PackageCheck size={18} />
          </div>
          <div className="insight-label">Fleet patch compliance</div>
          <div className="insight-value tabular-nums">{avgCompliance}%</div>
          <TrendIndicator
            changePct={calcPctDelta(avgCompliance, 68)}
            higherIsBetter={true}
            period="vs last cycle"
          />
          <div className="insight-detail">Weighted rollout completion</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon red">
            <ShieldAlert size={18} />
          </div>
          <div className="insight-label">Critical / high pending</div>
          <div className="insight-value tabular-nums">{criticalHighPending}</div>
          <TrendIndicator
            changePct={calcPctDelta(criticalHighPending, 4)}
            higherIsBetter={false}
            period="vs last cycle"
          />
          <div className="insight-detail">Requiring UAT or CAB window</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Pre-patch backup verified</div>
          <div className="insight-value tabular-nums">
            {backupVerifiedCount}/{patches.length}
          </div>
          <TrendIndicator
            changePct={calcPctDelta(
              patches.length ? Math.round((backupVerifiedCount / patches.length) * 100) : 100,
              83
            )}
            higherIsBetter={true}
            period="vs last cycle"
          />
          <div className="insight-detail">Rollback snapshot confirmed</div>
        </div>
      </div>

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>Controlled patch inventory &amp; rollout queue</h3>
            <p>Click any advisory to inspect CVE mapping, backup verification, or advance rollout stage</p>
          </div>
          <div className="heatmap-head-controls">
            <div className="seg-filter" role="tablist" aria-label="Filter patches">
              {(
                [
                  { id: 'ALL', label: `All (${patches.length})` },
                  { id: 'PENDING', label: 'In Flight' },
                  { id: 'CRITICAL_HIGH', label: 'Critical / High' },
                  { id: 'RESOLVED', label: 'Deployed' },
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
            <button type="button" className="btn-primary" onClick={onCreateNew}>
              <Plus size={15} /> Register patch
            </button>
          </div>
        </div>
        <div className="table-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patch ID, CVE, target asset or service..."
            />
          </div>
          <span className="cat-meta-text tabular-nums">
            Showing {visible.length} of {patches.length} packages
          </span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>PATCH / CVE</th>
                <th>ADVISORY &amp; ASSET</th>
                <th>RING</th>
                <th>PRIORITY</th>
                <th>COMPLIANCE</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {visible.length ? (
                visible.map((p) => {
                  const pct = p.compliancePct ?? (CLOSED_STATUSES.has(p.status) ? 100 : 50);
                  return (
                    <tr key={p.id} onClick={() => setSelectedId(p.id)}>
                      <td>
                        <b className="record-key tabular-nums">{p.recordKey}</b>
                        <small className="tabular-nums">{p.cveRef || 'Security Errata'}</small>
                      </td>
                      <td>
                        <b className="record-title">{p.title}</b>
                        <small>
                          {p.affectedAsset || 'Fleet'} · {p.service || 'Infrastructure'}
                        </small>
                      </td>
                      <td>
                        <span>{formatLabel(p.rolloutRing || 'PROD_WAVE_1')}</span>
                        <small>{p.owner || 'Patch Ops'}</small>
                      </td>
                      <td>
                        <span className={`priority ${p.priority.toLowerCase()}`}>
                          <i />
                          {p.priority}
                        </span>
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
                        <span className={`status-pill ${p.status.toLowerCase()}`}>
                          {formatLabel(p.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    No patch advisories match the active filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedPatch && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedId(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  <span className="record-key tabular-nums">{selectedPatch.recordKey}</span>
                  <span className={`status-pill ${selectedPatch.status.toLowerCase()}`}>
                    {formatLabel(selectedPatch.status)}
                  </span>
                </div>
                <h2>{selectedPatch.title}</h2>
                <p>{selectedPatch.description || 'Controlled security patch advisory.'}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSelectedId(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="risk-detail-meta-grid">
              <div>
                <small>Linked CVE / Advisory</small>
                <b className="tabular-nums">{selectedPatch.cveRef || 'Vendor Security Bulletin'}</b>
              </div>
              <div>
                <small>Rollout ring &amp; asset</small>
                <b>
                  {formatLabel(selectedPatch.rolloutRing || 'PROD_WAVE_1')} · {selectedPatch.affectedAsset || '—'}
                </b>
              </div>
              <div>
                <small>Backup &amp; rollback check</small>
                <b>{selectedPatch.backupVerified !== false ? 'Snapshot verified' : 'Verification pending'}</b>
              </div>
              <div>
                <small>Owner</small>
                <b>{selectedPatch.owner || 'Patch Operations'}</b>
              </div>
            </div>
            <WorkflowCycleStepper
              domain="PATCH"
              variant="interactive"
              itemLabel={selectedPatch.recordKey}
              currentStep={inferWorkflowStep('PATCH', selectedPatch.status, selectedPatch.workflowStep)}
              busy={busyId === String(selectedPatch.id)}
              onAdvanceStep={
                onAdvanceWorkflow
                  ? (nextStep) => onAdvanceWorkflow(selectedPatch.id, nextStep)
                  : undefined
              }
              onStepTo={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow(selectedPatch.id, step)
                  : undefined
              }
            />
            <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div className="row-actions">
                {selectedPatch.status === 'OPEN' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busyId === String(selectedPatch.id)}
                    onClick={() => onUpdateStatus(selectedPatch, 'IN_PROGRESS')}
                  >
                    Start UAT validation
                  </button>
                )}
                {selectedPatch.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busyId === String(selectedPatch.id)}
                    onClick={() => onUpdateStatus(selectedPatch, 'PENDING_APPROVAL')}
                  >
                    Submit to CAB
                  </button>
                )}
                {!CLOSED_STATUSES.has(selectedPatch.status) && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busyId === String(selectedPatch.id)}
                    onClick={() => onUpdateStatus(selectedPatch, 'RESOLVED')}
                  >
                    <CheckCircle2 size={15} /> Verify deployed
                  </button>
                )}
              </div>
              <button type="button" className="btn-secondary" onClick={() => setSelectedId(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SecurityTicketingDashboard({
  records,
  onUpdateStatus,
  onAdvanceWorkflow,
  onCreateNew,
  onNavigate,
  busyId,
}: {
  records: WorkRecord[];
  onUpdateStatus: (record: WorkRecord, nextStatus: string) => Promise<void>;
  onAdvanceWorkflow?: (id: number, stepIndex: number) => Promise<void>;
  onCreateNew: () => void;
  onNavigate?: (target: string) => void;
  busyId: string | null;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'NEW_OPEN' | 'IN_PROGRESS' | 'RESOLVED'>('ALL');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [selectedScope, setSelectedScope] = useState('ALL');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const tickets = useMemo(() => records.filter((r) => r.type === 'TICKET'), [records]);
  const openTickets = useMemo(
    () => tickets.filter((t) => !CLOSED_STATUSES.has(t.status)),
    [tickets]
  );
  const newQueue = useMemo(() => tickets.filter((t) => t.status === 'NEW').length, [tickets]);
  const highCrit = useMemo(
    () => openTickets.filter((t) => ['CRITICAL', 'HIGH'].includes(t.priority)).length,
    [openTickets]
  );
  const resolvedCount = useMemo(
    () => tickets.filter((t) => CLOSED_STATUSES.has(t.status)).length,
    [tickets]
  );

  const categoryChartData = useMemo(() => {
    const map = new Map<string, { category: string; open: number; resolved: number; total: number }>();
    for (const t of tickets) {
      const cat = t.category || t.service || 'Security Review';
      const entry = map.get(cat) || { category: cat, open: 0, resolved: 0, total: 0 };
      if (CLOSED_STATUSES.has(t.status)) entry.resolved += 1;
      else entry.open += 1;
      entry.total += 1;
      map.set(cat, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [tickets]);

  const stepCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const t of tickets) {
      const s = inferWorkflowStep('TICKET', t.status, t.workflowStep);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [tickets]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (selectedStep !== null && inferWorkflowStep('TICKET', t.status, t.workflowStep) !== selectedStep) {
        return false;
      }
      if (selectedScope !== 'ALL') {
        const hay = `${t.category || ''} ${t.service || ''} ${t.title}`.toLowerCase();
        if (selectedScope === 'FIREWALL' && !hay.includes('firewall') && !hay.includes('acl') && !hay.includes('pay')) return false;
        if (selectedScope === 'IAM' && !hay.includes('iam') && !hay.includes('access') && !hay.includes('pam')) return false;
        if (selectedScope === 'PKI' && !hay.includes('pki') && !hay.includes('cert') && !hay.includes('tls')) return false;
      }
      if (filter === 'NEW_OPEN' && !['NEW', 'OPEN'].includes(t.status)) return false;
      if (filter === 'IN_PROGRESS' && !['IN_PROGRESS', 'IN_REVIEW'].includes(t.status)) return false;
      if (filter === 'RESOLVED' && !CLOSED_STATUSES.has(t.status)) return false;
      if (!q) return true;
      return `${t.recordKey} ${t.title} ${t.category || ''} ${t.service || ''} ${t.affectedAsset || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, filter, search, selectedStep, selectedScope]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedId) ?? null,
    [tickets, selectedId]
  );

  const fwOpen = openTickets.filter((t) => `${t.category} ${t.title}`.toLowerCase().includes('firewall')).length;
  const iamOpen = openTickets.filter((t) => `${t.category} ${t.title}`.toLowerCase().includes('access')).length;
  const pkiOpen = Math.max(0, openTickets.length - fwOpen - iamOpen);
  const completionPct = tickets.length ? Math.round((resolvedCount / tickets.length) * 100) : 100;
  const wfSteps = MODULE_WORKFLOWS.TICKET.steps;

  return (
    <div className="cat-stack">
      <TelemetryCommandDeck
        overviewTitle="Security Desk Intake Overview"
        overviewSubtitle="Maker-checker queue & SLA evolution"
        overviewSpark={[
          { label: 'D-6', value: 5 },
          { label: 'D-5', value: 7 },
          { label: 'D-4', value: 6 },
          { label: 'D-3', value: 8 },
          { label: 'D-2', value: 5 },
          { label: 'D-1', value: 6 },
          { label: 'Now', value: Math.max(2, openTickets.length) },
        ]}
        overviewSparkColor="#38bdf8"
        overviewMetrics={[
          {
            label: 'Open',
            value: openTickets.length,
            deltaPct: calcPctDelta(openTickets.length, 6),
            higherIsBetter: false,
          },
          {
            label: 'New Intake',
            value: newQueue,
            deltaPct: calcPctDelta(newQueue, 3),
            higherIsBetter: false,
          },
          {
            label: 'Crit/High',
            value: highCrit,
            deltaPct: calcPctDelta(highCrit, 3),
            higherIsBetter: false,
          },
          {
            label: 'Resolved',
            value: resolvedCount,
            deltaPct: calcPctDelta(resolvedCount, 1),
            higherIsBetter: true,
          },
        ]}
        breakdownTitle="Tickets by Priority"
        breakdownSubtitle="Service desk queue"
        breakdownTotal={tickets.length}
        breakdownSlices={[
          { name: 'Critical', value: Math.max(1, tickets.filter((t) => t.priority === 'CRITICAL').length), color: '#f43f5e', filterKey: 'NEW_OPEN' },
          { name: 'High', value: Math.max(1, tickets.filter((t) => t.priority === 'HIGH').length), color: '#f97316', filterKey: 'IN_PROGRESS' },
          { name: 'Medium', value: Math.max(1, tickets.filter((t) => t.priority === 'MEDIUM').length), color: '#eab308', filterKey: 'NEW_OPEN' },
          { name: 'Low', value: Math.max(1, tickets.filter((t) => t.priority === 'LOW').length), color: '#10b981', filterKey: 'RESOLVED' },
        ]}
        onSelectBreakdown={(key) => {
          if (key === 'NEW_OPEN' || key === 'IN_PROGRESS' || key === 'RESOLVED') {
            setFilter(key);
          } else {
            setFilter('ALL');
          }
        }}
        feedTitle="Service Desk Activity Feed"
        feedSubtitle="Live firewall, PKI & access requests"
        feedItems={tickets.slice(0, 5).map((t, idx) => ({
          id: String(t.id),
          severity: (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(t.priority)
            ? t.priority
            : 'MEDIUM') as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW',
          title: t.title,
          subtitle: `${t.recordKey} · ${t.category || t.service || 'Security Desk'}`,
          timestamp: formatClock(t.updatedAt, idx),
          onClick: () => setSelectedId(t.id),
        }))}
        hubTitle="Security Service Catalog & Approval Topology"
        hubSubtitle="Click any security service domain to filter active requests"
        hubScopes={[
          { key: 'ALL', label: 'All Service Domains' },
          { key: 'FIREWALL', label: 'Firewall & ACL' },
          { key: 'IAM', label: 'IAM & Privileged Access' },
          { key: 'PKI', label: 'PKI & AppSec Reviews' },
        ]}
        selectedScope={selectedScope}
        onSelectScope={setSelectedScope}
        hubCenterHeadline={highCrit > 0 ? 'PRIORITY DESK ROUTING ACTIVE' : 'SECURITY DESK ON SLA'}
        hubCenterSubline={`${openTickets.length} open requests · Maker-checker peer validation`}
        hubCenterTone={highCrit > 1 ? 'warn' : 'nominal'}
        topologyNodes={[
          {
            id: 'tkt-fw',
            label: 'Firewall & DMZ ACLs',
            sub: 'open',
            x: 132,
            y: 84,
            count: fwOpen,
            status: fwOpen > 1 ? 'warn' : 'nominal',
            scopeKey: 'FIREWALL',
          },
          {
            id: 'tkt-iam',
            label: 'IAM & PAM Approvals',
            sub: 'open',
            x: 320,
            y: 44,
            count: iamOpen,
            status: iamOpen > 1 ? 'warn' : 'nominal',
            scopeKey: 'IAM',
          },
          {
            id: 'tkt-pki',
            label: 'PKI & Certificates',
            sub: 'open',
            x: 508,
            y: 84,
            count: pkiOpen,
            status: 'nominal',
            scopeKey: 'PKI',
          },
          {
            id: 'tkt-hard',
            label: 'Baseline Hardening',
            sub: 'total',
            x: 122,
            y: 224,
            count: tickets.length,
            status: 'nominal',
            scopeKey: 'ALL',
          },
          {
            id: 'tkt-rev',
            label: 'Maker-Checker Audit',
            sub: 'verified',
            x: 518,
            y: 224,
            count: resolvedCount,
            status: 'nominal',
            scopeKey: 'ALL',
          },
          {
            id: 'tkt-sla',
            label: 'SLA Closure Gate',
            sub: 'completion %',
            x: 320,
            y: 262,
            count: completionPct,
            status: 'nominal',
            scopeKey: 'ALL',
          },
        ]}
        infraCards={[
          {
            id: 'tkt-net-card',
            title: 'Firewall & ACL',
            subtitle: 'Network Controls',
            icon: 'network',
            primaryLabel: 'Controlled',
            primaryValue: Math.max(0, tickets.length - fwOpen),
            secondaryLabel: 'Open',
            secondaryValue: fwOpen,
            sparkData: [
              { t: '1', v: 70 },
              { t: '2', v: 76 },
              { t: '3', v: 82 },
              { t: '4', v: 85 },
              { t: '5', v: 90 },
            ],
            onClick: () => setSelectedScope(selectedScope === 'FIREWALL' ? 'ALL' : 'FIREWALL'),
          },
          {
            id: 'tkt-iam-card',
            title: 'IAM & Access',
            subtitle: 'SoD Enforcement',
            icon: 'shield',
            primaryLabel: 'Approved',
            primaryValue: resolvedCount,
            secondaryLabel: 'Pending',
            secondaryValue: iamOpen,
            sparkData: [
              { t: '1', v: 78 },
              { t: '2', v: 81 },
              { t: '3', v: 84 },
              { t: '4', v: 89 },
              { t: '5', v: 92 },
            ],
            onClick: () => setSelectedScope(selectedScope === 'IAM' ? 'ALL' : 'IAM'),
          },
          {
            id: 'tkt-pki-card',
            title: 'PKI & AppSec',
            subtitle: 'Hardening Queue',
            icon: 'endpoints',
            primaryLabel: 'Fulfilled',
            primaryValue: resolvedCount,
            secondaryLabel: 'New Intake',
            secondaryValue: newQueue,
            sparkData: [
              { t: '1', v: 74 },
              { t: '2', v: 78 },
              { t: '3', v: 83 },
              { t: '4', v: 86 },
              { t: '5', v: 91 },
            ],
            onClick: () => setSelectedScope(selectedScope === 'PKI' ? 'ALL' : 'PKI'),
          },
        ]}
        engineTitle="Ticketing & Maker-Checker Engine"
        engineSubtitle="13-step intake-to-verification workflow"
        engineProgressLabel="Service Desk Completion Rate"
        engineProgressPct={Math.max(25, completionPct)}
        engineStages={[
          {
            id: 't1',
            label: wfSteps[1]?.label || 'Intake Validation',
            meta: `${stepCounts[2] || 0} in intake`,
            active: selectedStep === 2,
            onClick: () => setSelectedStep(selectedStep === 2 ? null : 2),
          },
          {
            id: 't4',
            label: wfSteps[3]?.label || 'Maker-Checker Approval',
            meta: `${stepCounts[4] || 0} in approval`,
            active: selectedStep === 4,
            onClick: () => setSelectedStep(selectedStep === 4 ? null : 4),
          },
          {
            id: 't7',
            label: wfSteps[6]?.label || 'Technical Fulfillment',
            meta: `${stepCounts[7] || 0} executing`,
            active: selectedStep === 7,
            onClick: () => setSelectedStep(selectedStep === 7 ? null : 7),
          },
          {
            id: 't10',
            label: wfSteps[9]?.label || 'Peer Review & Closure',
            meta: `${resolvedCount} verified`,
            active: selectedStep === 10,
            onClick: () => setSelectedStep(selectedStep === 10 ? null : 10),
          },
        ]}
        vectorsTitle="Top Ticket Categories"
        vectorsSubtitle="Volume by domain"
        vectors={(categoryChartData.length
          ? categoryChartData.slice(0, 4).map((c, idx) => ({
              name: c.category,
              pct: tickets.length ? Math.round((c.total / tickets.length) * 100) : 25,
              valueText: `${c.total} req`,
              color: ['#38bdf8', '#f97316', '#eab308', '#10b981'][idx % 4],
            }))
          : [
              { name: 'Firewall Rule Review', pct: 40, valueText: '40%', color: '#38bdf8' },
              { name: 'PKI / Certificate Ops', pct: 28, valueText: '28%', color: '#f97316' },
              { name: 'Privilege / PAM Grant', pct: 20, valueText: '20%', color: '#eab308' },
              { name: 'Baseline Hardening', pct: 12, valueText: '12%', color: '#10b981' },
            ])}
        complianceTitle="Service Desk SLA Status"
        complianceSubtitle="Audit & Governance Controls"
        complianceRings={[
          { label: 'SLA Met', subLabel: 'On Time', pct: 91, color: '#10b981', onClick: () => onNavigate?.('APPROVALS') },
          { label: 'SoD Check', subLabel: 'Enforced', pct: 100, color: '#22d3ee', onClick: () => onNavigate?.('IDENTITY') },
          { label: 'Peer QA', subLabel: 'Verified', pct: 88, color: '#38bdf8', onClick: () => onNavigate?.('APPROVALS') },
          { label: 'Evidence', subLabel: 'Archived', pct: 96, color: '#10b981', onClick: () => onNavigate?.('COMPLIANCE') },
        ]}
        complianceActionLabel="Open My Approvals & Escalations"
        onComplianceAction={() => onNavigate?.('APPROVALS')}
      />

      <WorkflowCycleStepper
        domain="TICKET"
        variant="board"
        stepCounts={stepCounts}
        selectedFilterStep={selectedStep}
        onSelectStep={setSelectedStep}
      />

      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <Ticket size={18} />
          </div>
          <div className="insight-label">Open security tickets</div>
          <div className="insight-value tabular-nums">{openTickets.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(openTickets.length, 6)}
            higherIsBetter={false}
            period="vs last week"
          />
          <div className="insight-detail tabular-nums">{tickets.length} total requests</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <Clock3 size={18} />
          </div>
          <div className="insight-label">New triage intake</div>
          <div className="insight-value tabular-nums">{newQueue}</div>
          <TrendIndicator
            changePct={calcPctDelta(newQueue, 3)}
            higherIsBetter={false}
            period="vs last week"
          />
          <div className="insight-detail">Awaiting analyst assignment</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon red">
            <ShieldAlert size={18} />
          </div>
          <div className="insight-label">Critical / high priority</div>
          <div className="insight-value tabular-nums">{highCrit}</div>
          <TrendIndicator
            changePct={calcPctDelta(highCrit, 3)}
            higherIsBetter={false}
            period="vs last week"
          />
          <div className="insight-detail">Hardening, PKI &amp; firewall ACLs</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon green">
            <CheckCircle2 size={18} />
          </div>
          <div className="insight-label">Completed requests</div>
          <div className="insight-value tabular-nums">{resolvedCount}</div>
          <TrendIndicator
            changePct={calcPctDelta(resolvedCount, 1)}
            higherIsBetter={true}
            period="vs last week"
          />
          <div className="insight-detail">Verified within security SLA</div>
        </div>
      </div>

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>Security ticketing &amp; service queue</h3>
            <p>Click any request to inspect technical scope, assign action, or mark resolved</p>
          </div>
          <div className="heatmap-head-controls">
            <div className="seg-filter" role="tablist" aria-label="Filter tickets">
              {(
                [
                  { id: 'ALL', label: `All (${tickets.length})` },
                  { id: 'NEW_OPEN', label: 'New / Open' },
                  { id: 'IN_PROGRESS', label: 'In Progress' },
                  { id: 'RESOLVED', label: 'Resolved' },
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
            <button type="button" className="btn-primary" onClick={onCreateNew}>
              <Plus size={15} /> New ticket
            </button>
          </div>
        </div>
        <div className="table-toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket key, category, service or owner..."
            />
          </div>
          <span className="cat-meta-text tabular-nums">
            Showing {visible.length} of {tickets.length} tickets
          </span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>TICKET</th>
                <th>REQUEST &amp; CATEGORY</th>
                <th>SERVICE / ASSET</th>
                <th>PRIORITY</th>
                <th>STATUS</th>
                <th>OWNER</th>
              </tr>
            </thead>
            <tbody>
              {visible.length ? (
                visible.map((t) => (
                  <tr key={t.id} onClick={() => setSelectedId(t.id)}>
                    <td>
                      <b className="record-key tabular-nums">{t.recordKey}</b>
                      <small className="tabular-nums">{formatAge(t.createdAt)}</small>
                    </td>
                    <td>
                      <b className="record-title">{t.title}</b>
                      <small>{t.category || 'Security Service Desk'}</small>
                    </td>
                    <td>
                      <span>{t.service || 'Security'}</span>
                      <small>{t.affectedAsset || '—'}</small>
                    </td>
                    <td>
                      <span className={`priority ${t.priority.toLowerCase()}`}>
                        <i />
                        {t.priority}
                      </span>
                    </td>
                    <td>
                      <span className={`status-pill ${t.status.toLowerCase()}`}>
                        {formatLabel(t.status)}
                      </span>
                    </td>
                    <td>{t.owner || 'Unassigned'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    No security tickets match the active filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedTicket && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedId(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="risk-modal-kicker">
                  <span className="record-key tabular-nums">{selectedTicket.recordKey}</span>
                  <span className={`status-pill ${selectedTicket.status.toLowerCase()}`}>
                    {formatLabel(selectedTicket.status)}
                  </span>
                </div>
                <h2>{selectedTicket.title}</h2>
                <p>{selectedTicket.description || 'Security desk service request.'}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSelectedId(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="risk-detail-meta-grid">
              <div>
                <small>Category</small>
                <b>{selectedTicket.category || 'Security Review'}</b>
              </div>
              <div>
                <small>Service &amp; Asset</small>
                <b>
                  {selectedTicket.service || '—'} · {selectedTicket.affectedAsset || '—'}
                </b>
              </div>
              <div>
                <small>Assigned team</small>
                <b>{selectedTicket.owner || 'Unassigned'}</b>
              </div>
              <div>
                <small>Requester</small>
                <b>{selectedTicket.requester || 'bank-user@bank.local'}</b>
              </div>
            </div>
            <WorkflowCycleStepper
              domain="TICKET"
              variant="interactive"
              itemLabel={selectedTicket.recordKey}
              currentStep={inferWorkflowStep('TICKET', selectedTicket.status, selectedTicket.workflowStep)}
              busy={busyId === String(selectedTicket.id)}
              onAdvanceStep={
                onAdvanceWorkflow
                  ? (nextStep) => onAdvanceWorkflow(selectedTicket.id, nextStep)
                  : undefined
              }
              onStepTo={
                onAdvanceWorkflow
                  ? (step) => onAdvanceWorkflow(selectedTicket.id, step)
                  : undefined
              }
            />
            <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div className="row-actions">
                {['NEW', 'OPEN'].includes(selectedTicket.status) && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busyId === String(selectedTicket.id)}
                    onClick={() => onUpdateStatus(selectedTicket, 'IN_PROGRESS')}
                  >
                    Start work
                  </button>
                )}
                {selectedTicket.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busyId === String(selectedTicket.id)}
                    onClick={() => onUpdateStatus(selectedTicket, 'IN_REVIEW')}
                  >
                    Send for peer review
                  </button>
                )}
                {!CLOSED_STATUSES.has(selectedTicket.status) && (
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busyId === String(selectedTicket.id)}
                    onClick={() => onUpdateStatus(selectedTicket, 'RESOLVED')}
                  >
                    <CheckCircle2 size={15} /> Complete ticket
                  </button>
                )}
              </div>
              <button type="button" className="btn-secondary" onClick={() => setSelectedId(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
