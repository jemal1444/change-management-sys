import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  CloudCog,
  FileWarning,
  GitBranch,
  GitPullRequest,
  KeyRound,
  LockKeyhole,
  Play,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {
  assessChange,
  closeChange,
  createChange,
  decideChange,
  recordImplementation,
  scheduleChange,
  startChange,
  submitChange,
} from './changeApi';
import {
  ChangeAuditEvent,
  CmdbAsset,
  EnterpriseOverviewData,
  getChangeHistory,
} from './enterpriseApi';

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
}: {
  data: EnterpriseOverviewData;
  mode: 'CHANGE' | 'CALENDAR';
  onReload: () => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [audits, setAudits] = useState<ChangeAuditEvent[]>([]);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showNewRfc, setShowNewRfc] = useState(false);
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

  return (
    <div className="cat-stack">
      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <CalendarClock size={16} /> Maintenance windows &amp; CBS blackout periods
              </h3>
              <p>Scheduled production implementations vs protected banking freeze windows</p>
            </div>
            <button className="btn-primary" onClick={() => setShowNewRfc(true)}>
              <Plus size={15} /> New full RFC
            </button>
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
            <span className="data-tag tabular-nums">{data.allChanges.length} RFCs</span>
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
                {data.allChanges.map((c) => (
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
                ))}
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
                const record = selectedChange.approvals?.find((a) => a.stage === st);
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
                    <small>{st}</small>
                    <b>{record ? `${record.decision} (${record.approver})` : 'Pending'}</b>
                  </div>
                );
              })}
            </div>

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
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() =>
                      runLifecycle(() =>
                        scheduleChange(selectedChange.id, {
                          start: new Date(Date.now() + 86_400_000).toISOString(),
                          end: new Date(Date.now() + 93_600_000).toISOString(),
                        })
                      )
                    }
                  >
                    Schedule maintenance window
                  </button>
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
                {selectedChange.status === 'VERIFYING' && (
                  <button
                    className="btn-primary"
                    disabled={busy}
                    onClick={() =>
                      runLifecycle(() =>
                        closeChange(selectedChange.id, {
                          result: 'SUCCESS',
                          postReview: 'Post-implementation verification passed with zero errors.',
                        })
                      )
                    }
                  >
                    Complete &amp; close RFC
                  </button>
                )}
              </div>
              <button className="btn-secondary" onClick={() => setSelectedId(null)}>
                Close
              </button>
            </div>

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

export function CmdbDependencyView({ data }: { data: EnterpriseOverviewData }) {
  const [selectedAsset, setSelectedAsset] = useState<CmdbAsset>(data.cmdbAssets[0]);

  return (
    <div className="cat-stack">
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
            const isSelected = selectedAsset.name === node.asset;
            return (
              <div className="dep-step-wrap" key={node.id}>
                <button
                  className={`dep-node ${isSelected ? 'selected' : ''}`}
                  onClick={() => linked && setSelectedAsset(linked)}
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
                {data.cmdbAssets.map((a) => (
                  <tr
                    key={a.assetId}
                    className={selectedAsset.assetId === a.assetId ? 'row-selected' : ''}
                    onClick={() => setSelectedAsset(a)}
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

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Selected CI profile</h3>
              <p>{selectedAsset.assetId} · {selectedAsset.service}</p>
            </div>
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
                <small>Upstream callers</small>
                <b>{selectedAsset.upstream.join(', ')}</b>
              </div>
              <div>
                <small>Downstream dependencies</small>
                <b>{selectedAsset.downstream.join(', ')}</b>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export function VulnerabilityView({
  data,
  onRemediate,
  busyId,
  onNavigate,
}: {
  data: EnterpriseOverviewData;
  onRemediate: (id: string) => void;
  busyId: string | null;
  onNavigate: (view: string) => void;
}) {
  return (
    <div className="cat-stack">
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
          <button className="text-btn" onClick={() => onNavigate('RISK_DASH')}>
            View Risk Heatmap <ArrowRight size={14} />
          </button>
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
              {data.vulnerabilities.map((v) => (
                <tr key={v.id}>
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
                    <small>
                      {v.slaDaysRemaining < 0
                        ? `${Math.abs(v.slaDaysRemaining)}d overdue`
                        : `${v.slaDaysRemaining}d left`}
                    </small>
                  </td>
                  <td className="tabular-nums">
                    <b>{v.linkedTicket} → {v.linkedChange}</b>
                    <small>Patch {v.linkedPatch} · Risk {v.linkedRisk}</small>
                  </td>
                  <td>
                    <span className={`status-pill ${v.status.toLowerCase()}`}>
                      {formatStatus(v.status)}
                    </span>
                  </td>
                  <td>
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
    </div>
  );
}

export function ProblemRcaView({
  data,
  onAdvance,
  busyId,
}: {
  data: EnterpriseOverviewData;
  onAdvance: (id: string) => void;
  busyId: string | null;
}) {
  return (
    <div className="cat-stack">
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
          <span className="data-tag tabular-nums">{data.problems.length} PROBLEMS</span>
        </div>
        <div className="compact-list">
          {data.problems.map((p) => (
            <div className="failed-item" key={p.id}>
              <div className="failed-top">
                <div>
                  <span className="record-key tabular-nums">
                    {p.id} · {p.service} · Linked Change {p.linkedChange}
                  </span>
                  <b>{p.title}</b>
                </div>
                <div className="row-actions">
                  <span className={`status-pill ${p.status.toLowerCase()}`}>
                    {formatStatus(p.status)}
                  </span>
                  {p.status !== 'CLOSED' && (
                    <button
                      className="btn-inline"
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
    </div>
  );
}

export function ComplianceAuditView({
  data,
  onUpdateFinding,
  busyId,
}: {
  data: EnterpriseOverviewData;
  onUpdateFinding: (id: string) => void;
  busyId: string | null;
}) {
  return (
    <div className="cat-stack">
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
          </div>
          <div className="compact-list">
            {data.auditFindings.map((f) => (
              <div className="failed-item" key={f.id}>
                <div className="failed-top">
                  <div>
                    <span className="record-key tabular-nums">
                      {f.id} · {f.framework} · Evidence {f.evidenceRef}
                    </span>
                    <b>{f.title}</b>
                  </div>
                  <div className="row-actions">
                    <span className={`status-pill ${f.status.toLowerCase()}`}>
                      {formatStatus(f.status)}
                    </span>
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
  return (
    <div className="cat-stack">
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
                <span
                  className={`status-pill ${
                    intg.status === 'CONNECTED' ? 'approved' : 'pending'
                  }`}
                >
                  {intg.status.toLowerCase()}
                </span>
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
    </div>
  );
}

export function IdentitySodView({ data }: { data: EnterpriseOverviewData }) {
  return (
    <div className="cat-stack">
      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>
              <Users size={16} /> Banking RBAC Roles &amp; Segregation of Duties (Phase 03)
            </h3>
            <p>
              Keycloak OIDC + Active Directory RBAC separating technical administration from business
              approvals and audit logs.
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
