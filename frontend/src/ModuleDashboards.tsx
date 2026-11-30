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
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WorkRecord } from './api';
import { calcPctDelta, TrendIndicator } from './TrendIndicator';
import { WorkflowCycleStepper } from './WorkflowCycleStepper';
import { inferWorkflowStep } from './workflows';

const DARK_TOOLTIP = {
  backgroundColor: '#0d1523',
  borderRadius: 8,
  border: '1px solid #24354e',
  fontSize: 11,
  color: '#e2e8f0',
};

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

  const serviceVolumeData = useMemo(() => {
    const byService = new Map<
      string,
      { service: string; criticalHigh: number; mediumLow: number; total: number }
    >();
    for (const inc of incidents) {
      const svc = inc.service || 'Infrastructure';
      const entry = byService.get(svc) || {
        service: svc.length > 16 ? `${svc.slice(0, 14)}…` : svc,
        criticalHigh: 0,
        mediumLow: 0,
        total: 0,
      };
      if (inc.priority === 'CRITICAL' || inc.priority === 'HIGH') {
        entry.criticalHigh += 1;
      } else {
        entry.mediumLow += 1;
      }
      entry.total += 1;
      byService.set(svc, entry);
    }
    return Array.from(byService.values()).sort((a, b) => b.total - a.total).slice(0, 6);
  }, [incidents]);

  const stageBreakdown = useMemo(() => {
    const stages = [
      { key: 'OPEN_NEW', label: 'New / Open triage', statuses: ['NEW', 'OPEN'], cls: 'bar-red' },
      { key: 'IN_PROGRESS', label: 'Active containment', statuses: ['IN_PROGRESS'], cls: 'bar-amber' },
      { key: 'IN_REVIEW', label: 'Post-incident review', statuses: ['IN_REVIEW'], cls: 'bar-blue' },
      { key: 'RESOLVED', label: 'Resolved & closed', statuses: ['RESOLVED', 'CLOSED'], cls: 'bar-green' },
    ];
    return stages.map((st) => {
      const count = incidents.filter((i) => st.statuses.includes(i.status)).length;
      const pct = incidents.length ? Math.round((count / incidents.length) * 100) : 0;
      return { ...st, count, pct };
    });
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
      if (filter === 'ACTIVE' && CLOSED_STATUSES.has(i.status)) return false;
      if (filter === 'CRITICAL_HIGH' && !['CRITICAL', 'HIGH'].includes(i.priority)) return false;
      if (filter === 'RESOLVED' && !['RESOLVED', 'CLOSED'].includes(i.status)) return false;
      if (!q) return true;
      return `${i.recordKey} ${i.title} ${i.service || ''} ${i.affectedAsset || ''} ${i.owner || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [incidents, filter, search, selectedStep]);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedId) ?? null,
    [incidents, selectedId]
  );

  return (
    <div className="cat-stack">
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

        <button className="insight-card" onClick={() => onNavigate('SOC')}>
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

      <div className="admin-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <AlertOctagon size={16} /> Incidents by banking service &amp; severity
              </h3>
              <p>Distribution of SEV-1/2 critical incidents versus moderate/low events</p>
            </div>
            <button className="text-btn" onClick={() => onNavigate('SOC')}>
              SOC Heatmap <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={serviceVolumeData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis dataKey="service" tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Bar dataKey="criticalHigh" name="Critical / High" stackId="inc" fill="#df6269" />
                <Bar dataKey="mediumLow" name="Medium / Low" stackId="inc" fill="#3977d5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Clock3 size={16} /> Response lifecycle pipeline
              </h3>
              <p>Phase 07 containment-to-closure progression across active ledger</p>
            </div>
          </div>
          <div className="framework-list">
            {stageBreakdown.map((st) => (
              <div className="framework-row" key={st.key}>
                <div className="framework-top">
                  <div>
                    <b>{st.label}</b>
                    <span className="cat-meta-text tabular-nums">{st.count} incidents</span>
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
  busyId,
}: {
  records: WorkRecord[];
  onUpdateStatus: (record: WorkRecord, nextStatus: string) => Promise<void>;
  onAdvanceWorkflow?: (id: number, stepIndex: number) => Promise<void>;
  onCreateNew: () => void;
  busyId: string | null;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'CRITICAL_HIGH' | 'RESOLVED'>('ALL');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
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

  const rolloutChartData = useMemo(
    () =>
      patches.map((p) => ({
        key: p.recordKey.replace('PAT-2026-', 'PAT-'),
        compliance:
          p.compliancePct ??
          (CLOSED_STATUSES.has(p.status) ? 100 : p.status === 'APPROVED' ? 80 : 50),
        target: 100,
      })),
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
      if (filter === 'PENDING' && CLOSED_STATUSES.has(p.status)) return false;
      if (filter === 'CRITICAL_HIGH' && !['CRITICAL', 'HIGH'].includes(p.priority)) return false;
      if (filter === 'RESOLVED' && !['RESOLVED', 'CLOSED'].includes(p.status)) return false;
      if (!q) return true;
      return `${p.recordKey} ${p.title} ${p.cveRef || ''} ${p.affectedAsset || ''} ${p.service || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [patches, filter, search, selectedStep]);

  const selectedPatch = useMemo(
    () => patches.find((p) => p.id === selectedId) ?? null,
    [patches, selectedId]
  );

  return (
    <div className="cat-stack">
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

      <div className="admin-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <HardDriveDownload size={16} /> Rollout completion by patch advisory
              </h3>
              <p>Percentage of targeted banking nodes patched per active advisory</p>
            </div>
            <span className="cat-meta-text tabular-nums">Target 100%</span>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={rolloutChartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis dataKey="key" tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Bar dataKey="compliance" name="Patched %" fill="#2866d8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <PackageCheck size={16} /> Deployment ring progression
              </h3>
              <p>Staged UAT canary through Core Banking production rollout rings</p>
            </div>
          </div>
          <div className="framework-list">
            {ringSummary.map((r) => (
              <div className="framework-row" key={r.ring}>
                <div className="framework-top">
                  <div>
                    <b>{formatLabel(r.ring)}</b>
                    <span className="cat-meta-text tabular-nums">{r.count} packages assigned</span>
                  </div>
                  <div className="framework-score tabular-nums">
                    <strong>{r.pct}%</strong>
                  </div>
                </div>
                <div className="progress-track">
                  <span
                    className={r.pct >= 80 ? 'bar-green' : r.pct >= 50 ? 'bar-blue' : 'bar-amber'}
                    style={{ width: `${Math.max(4, r.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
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
  busyId,
}: {
  records: WorkRecord[];
  onUpdateStatus: (record: WorkRecord, nextStatus: string) => Promise<void>;
  onAdvanceWorkflow?: (id: number, stepIndex: number) => Promise<void>;
  onCreateNew: () => void;
  busyId: string | null;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'NEW_OPEN' | 'IN_PROGRESS' | 'RESOLVED'>('ALL');
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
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
    const map = new Map<string, { category: string; open: number; resolved: number }>();
    for (const t of tickets) {
      const cat = t.category || t.service || 'Security Review';
      const entry = map.get(cat) || { category: cat, open: 0, resolved: 0 };
      if (CLOSED_STATUSES.has(t.status)) entry.resolved += 1;
      else entry.open += 1;
      map.set(cat, entry);
    }
    return Array.from(map.values());
  }, [tickets]);

  const priorityRows = useMemo(
    () =>
      (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((prio) => {
        const count = tickets.filter((t) => t.priority === prio).length;
        const pct = tickets.length ? Math.round((count / tickets.length) * 100) : 0;
        return { prio, count, pct };
      }),
    [tickets]
  );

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
      if (filter === 'NEW_OPEN' && !['NEW', 'OPEN'].includes(t.status)) return false;
      if (filter === 'IN_PROGRESS' && !['IN_PROGRESS', 'IN_REVIEW'].includes(t.status)) return false;
      if (filter === 'RESOLVED' && !CLOSED_STATUSES.has(t.status)) return false;
      if (!q) return true;
      return `${t.recordKey} ${t.title} ${t.category || ''} ${t.service || ''} ${t.affectedAsset || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [tickets, filter, search, selectedStep]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedId) ?? null,
    [tickets, selectedId]
  );

  return (
    <div className="cat-stack">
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

      <div className="admin-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Ticket size={16} /> Service desk volume by security domain
              </h3>
              <p>Active versus completed requests across firewall, PKI, hardening &amp; reviews</p>
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={235}>
              <BarChart data={categoryChartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={DARK_TOOLTIP} />
                <Bar dataKey="open" name="Open / Active" stackId="tkt" fill="#2866d8" />
                <Bar dataKey="resolved" name="Resolved" stackId="tkt" fill="#29bd83" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <ShieldCheck size={16} /> Queue priority distribution
              </h3>
              <p>Breakdown of security desk intake across SLA priority tiers</p>
            </div>
          </div>
          <div className="severity-list">
            {priorityRows.map((row) => (
              <div className="severity-row" key={row.prio}>
                <div className="severity-meta">
                  <span className={`priority ${row.prio.toLowerCase()}`}>
                    <i />
                    {row.prio}
                  </span>
                  <span className="cat-meta-text tabular-nums">
                    {row.count} tickets · {row.pct}%
                  </span>
                </div>
                <div className="progress-track">
                  <span
                    className={
                      row.prio === 'CRITICAL'
                        ? 'bar-red'
                        : row.prio === 'HIGH'
                        ? 'bar-amber'
                        : row.prio === 'MEDIUM'
                        ? 'bar-blue'
                        : 'bar-green'
                    }
                    style={{ width: `${Math.max(5, row.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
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
