import { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Layers,
  Plus,
  Rocket,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import {
  addWarRoomUpdate,
  advancePolicy,
  advanceRelease,
  advanceServiceRequest,
  completeCalendarItem,
  createPolicy,
  PlatformStateData,
  promoteEventToIncident,
  submitServiceRequest,
  testControl,
} from '../platformApi';
import { AiIntelligenceBanner } from './AiIntelligencePanel';

export function ServiceCatalogView({
  platform,
  onReload,
  onNavigate,
}: {
  platform: PlatformStateData;
  onReload: () => Promise<void>;
  onNavigate: (view: string) => void;
}) {
  const [selectedCat, setSelectedCat] = useState(platform.serviceCatalog[0]?.id || 'CAT-01');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('HIGH');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const handleSubmit = async () => {
    setBusy(true);
    setNotice('');
    try {
      const created = await submitServiceRequest({ catalogId: selectedCat, title: title.trim() || undefined, priority });
      setTitle('');
      await onReload();
      setNotice(`Service request ${created.id} & Work Order ${created.workOrderKey} created.`);
    } catch (e: any) {
      setNotice(e?.message || 'Unable to submit service request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="IT Service Management" insights={platform.aiInsights} onNavigate={onNavigate} />
      {notice && <div className="notice"><CheckCircle2 size={16} />{notice}</div>}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3><Layers size={16} /> Enterprise IT &amp; Security Service Catalog</h3>
            <p>Select a standardized banking IT service to generate a controlled Service Request, Work Order &amp; Ticket</p>
          </div>
          <button type="button" className="btn-inline" onClick={() => onNavigate('SERVICE_REQUESTS')}>
            View Requests ({platform.serviceRequests.length})
          </button>
        </div>
        <div className="suite-grid">
          {platform.serviceCatalog.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`suite-card text-left ${selectedCat === item.id ? 'border-cyan' : ''}`}
              onClick={() => setSelectedCat(item.id)}
            >
              <div className="suite-card-top">
                <strong>{item.id}</strong>
                <span className="status-pill approved">SLA {item.slaHours}h</span>
              </div>
              <b>{item.name}</b>
              <p>{item.description}</p>
              <div className="suite-card-foot">
                <span>Owner: {item.ownerTeam}</span>
                <small>Approver: {item.approverRole}</small>
              </div>
            </button>
          ))}
        </div>
        <div className="evidence-upload-bar" style={{ margin: '0 18px 18px' }}>
          <select value={selectedCat} onChange={(e) => setSelectedCat(e.target.value)} className="role-select">
            {platform.serviceCatalog.map((c) => <option key={c.id} value={c.id}>{c.id} · {c.name}</option>)}
          </select>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Specific banking system or justification..."
            style={{ flex: 1, minWidth: 220 }}
            className="role-select"
          />
          <select value={priority} onChange={(e) => setPriority(e.target.value)} className="role-select">
            <option value="LOW">LOW</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HIGH">HIGH</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
          <button type="button" className="btn-inline primary" disabled={busy} onClick={handleSubmit}>
            <Plus size={14} /> Submit Request
          </button>
        </div>
      </section>
    </div>
  );
}

export function ServiceRequestsView({
  platform,
  onReload,
  onNavigate,
}: {
  platform: PlatformStateData;
  onReload: () => Promise<void>;
  onNavigate: (view: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="IT Service Management" insights={platform.aiInsights} onNavigate={onNavigate} />
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3><ClipboardCheck size={16} /> Service Requests &amp; Work Order Queue</h3>
            <p>End-to-end employee request fulfillment and technical team work order assignment</p>
          </div>
          <button type="button" className="btn-inline primary" onClick={() => onNavigate('SERVICE_CATALOG')}>
            + New Request
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>REQUEST</th><th>WORK ORDER</th><th>REQUESTER</th><th>ASSIGNED TEAM</th><th>PRIORITY</th><th>STATUS</th><th>ACTION</th></tr>
            </thead>
            <tbody>
              {platform.serviceRequests.map((sr) => (
                <tr key={sr.id}>
                  <td><b className="record-key">{sr.id}</b><small>{sr.title}</small></td>
                  <td className="tabular-nums">{sr.workOrderKey}</td>
                  <td>{sr.requester}</td>
                  <td>{sr.assignedTeam}</td>
                  <td><span className={`priority ${sr.priority.toLowerCase()}`}><i />{sr.priority}</span></td>
                  <td><span className={`status-pill ${sr.status === 'FULFILLED' ? 'approved' : 'pending_approval'}`}>{sr.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  <td>
                    {sr.status !== 'FULFILLED' && (
                      <button
                        type="button"
                        className="btn-inline primary"
                        disabled={busyId === sr.id}
                        onClick={async () => {
                          setBusyId(sr.id);
                          await advanceServiceRequest(sr.id);
                          await onReload();
                          setBusyId(null);
                        }}
                      >
                        {sr.status === 'PENDING_APPROVAL' ? 'Approve' : 'Mark Fulfilled'}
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

export function MajorIncidentsView({
  platform,
  onReload,
  onNavigate,
}: {
  platform: PlatformStateData;
  onReload: () => Promise<void>;
  onNavigate: (view: string) => void;
}) {
  const [note, setNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="Major Incident" insights={platform.aiInsights} onNavigate={onNavigate} />

      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><AlertOctagon size={16} /> Major Incident War Room &amp; PIR</h3>
              <p>Critical banking bridge coordination, customer impact &amp; Post-Incident Review</p>
            </div>
          </div>
          <div className="compact-list">
            {platform.majorIncidents.map((mi) => (
              <div className="suite-card" style={{ margin: '10px 16px' }} key={mi.id}>
                <div className="suite-card-top">
                  <strong>{mi.id} · {mi.incidentKey} · {mi.severity}</strong>
                  <span className={`status-pill ${mi.status === 'RESOLVED' ? 'approved' : 'open'}`}>
                    {mi.status.replaceAll('_', ' ').toLowerCase()}
                  </span>
                </div>
                <b>{mi.title}</b>
                <p>Commander: {mi.commander} · Channels: {mi.impactedChannels.join(', ')} · Customer Impact: {mi.customerImpactPct}%</p>
                <div className="audit-timeline-box">
                  {mi.warRoomLog.map((l: any) => (
                    <div className="audit-line" key={l.id}>
                      <span>{l.note}</span>
                      <small>{l.author} · {new Date(l.timestamp).toLocaleTimeString()}</small>
                    </div>
                  ))}
                </div>
                <div className="suite-card-foot">
                  <small>RCA: {mi.rootCause}</small>
                  <small>Corrective Action: {mi.correctiveAction} · PIR: {mi.pirStatus}</small>
                </div>
                {mi.status !== 'RESOLVED' && (
                  <div className="evidence-upload-bar" style={{ marginTop: 8, marginBottom: 0 }}>
                    <input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Log War Room bridge update..."
                      className="role-select"
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      className="btn-inline"
                      disabled={busyId === mi.id || !note.trim()}
                      onClick={async () => {
                        setBusyId(mi.id);
                        await addWarRoomUpdate(mi.id, { note: note.trim() });
                        setNote('');
                        await onReload();
                        setBusyId(null);
                      }}
                    >
                      Post Update
                    </button>
                    <button
                      type="button"
                      className="btn-inline primary"
                      disabled={busyId === mi.id}
                      onClick={async () => {
                        setBusyId(mi.id);
                        await addWarRoomUpdate(mi.id, { note: 'PIR signed off & corrective actions linked.', completePir: true });
                        await onReload();
                        setBusyId(null);
                      }}
                    >
                      Complete PIR
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Activity size={16} /> Event Management Stream</h3>
              <p>Convert FortiSIEM / Infra / DB alerts directly into tracked incidents</p>
            </div>
          </div>
          <div className="compact-list">
            {platform.events.map((ev) => (
              <div className="compact-row static" key={ev.id}>
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key">{ev.id}</span>
                    <b>{ev.metric}</b>
                  </div>
                  <span className="cat-meta-text">{ev.source} · {ev.asset} ({ev.service})</span>
                </div>
                {ev.linkedIncident ? (
                  <span className="status-pill approved">{ev.linkedIncident}</span>
                ) : (
                  <button
                    type="button"
                    className="btn-inline primary"
                    disabled={busyId === ev.id}
                    onClick={async () => {
                      setBusyId(ev.id);
                      await promoteEventToIncident(ev.id);
                      await onReload();
                      setBusyId(null);
                    }}
                  >
                    Promote to Incident
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function ReleaseManagementView({
  platform,
  onReload,
  onNavigate,
}: {
  platform: PlatformStateData;
  onReload: () => Promise<void>;
  onNavigate: (view: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="Change Management" insights={platform.aiInsights} onNavigate={onNavigate} />
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3><Rocket size={16} /> Software &amp; Infrastructure Release Management</h3>
            <p>Track DevSecOps security gates, SAST/DAST clearance, CAB change links, and rollout status</p>
          </div>
          <button type="button" className="btn-inline" onClick={() => onNavigate('CHANGE')}>
            Open CAB Changes
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>RELEASE</th><th>SERVICE</th><th>CHANGE LINK</th><th>SECURITY GATE</th><th>TARGET DATE</th><th>STATUS</th><th>ACTION</th></tr>
            </thead>
            <tbody>
              {platform.releases.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.version}</b><small>{r.id} · {r.environment}</small></td>
                  <td>{r.service}<small>{r.owner}</small></td>
                  <td className="record-key">{r.changeKey}</td>
                  <td><span className={`status-pill ${r.securityGate === 'PASSED' ? 'approved' : 'open'}`}>{r.securityGate}</span><small>{r.sastScore}</small></td>
                  <td className="tabular-nums">{r.targetDate}</td>
                  <td><span className="status-pill in_progress">{r.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  <td>
                    {r.status !== 'DEPLOYED' && (
                      <button
                        type="button"
                        className="btn-inline primary"
                        disabled={busyId === r.id}
                        onClick={async () => {
                          setBusyId(r.id);
                          await advanceRelease(r.id);
                          await onReload();
                          setBusyId(null);
                        }}
                      >
                        Advance Stage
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

export function ItRiskAssessmentView({
  platform,
  onNavigate,
}: {
  platform: PlatformStateData;
  onNavigate: (view: string) => void;
}) {
  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="Enterprise Risk" insights={platform.aiInsights} onNavigate={onNavigate} />
      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><ShieldAlert size={16} /> Risk &amp; Control Self-Assessment (RCSA)</h3>
              <p>Inherent score, control effectiveness, residual exposure vs bank risk appetite</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('RISK_DASH')}>
              5×5 Heatmap
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>RCSA ID</th><th>DOMAIN</th><th>INHERENT</th><th>CONTROL %</th><th>RESIDUAL</th><th>APPETITE</th><th>STATUS</th></tr>
              </thead>
              <tbody>
                {platform.rcsaAssessments.map((r) => (
                  <tr key={r.id}>
                    <td className="record-key">{r.id}</td>
                    <td><b>{r.domain}</b><small>{r.owner}</small></td>
                    <td className="tabular-nums">{r.inherentScore}</td>
                    <td className="tabular-nums">{r.controlEffectiveness}%</td>
                    <td className="tabular-nums"><b>{r.residualScore}</b></td>
                    <td className="tabular-nums">{r.appetiteThreshold}</td>
                    <td><span className={`status-pill ${r.status === 'ABOVE_APPETITE' ? 'open' : 'approved'}`}>{r.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Business Impact Analysis (BIA) Summary</h3>
              <p>Tier-0 RTO/RPO tolerance limits feeding risk evaluation</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('CMDB_GRAPH')}>
              CMDB Service Map
            </button>
          </div>
          <div className="compact-list">
            {platform.biaRecords.map((b) => (
              <div className="compact-row static" key={b.id}>
                <div className="compact-main">
                  <b>{b.process} ({b.tier})</b>
                  <span className="cat-meta-text">RTO {b.targetRtoMin}m · RPO {b.targetRpoMin}m · MTD {b.mtdHours}h</span>
                </div>
                <strong className="tabular-nums">${(b.hourlyImpactUsd / 1000).toFixed(0)}k/hr</strong>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function PolicyManagementView({
  platform,
  onReload,
  onNavigate,
}: {
  platform: PlatformStateData;
  onReload: () => Promise<void>;
  onNavigate: (view: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState('IS Security Governance');
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="Regulatory Compliance" insights={platform.aiInsights} onNavigate={onNavigate} />
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3><FileText size={16} /> Policy &amp; Standard Lifecycle Management</h3>
            <p>Draft, review, approve, publish, and track staff attestation across governance standards</p>
          </div>
        </div>
        <div className="evidence-upload-bar" style={{ margin: '14px 18px' }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New banking security policy title..." className="role-select" style={{ flex: 1 }} />
          <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Owner team" className="role-select" />
          <button
            type="button"
            className="btn-inline primary"
            disabled={!title.trim()}
            onClick={async () => {
              await createPolicy({ title: title.trim(), owner });
              setTitle('');
              await onReload();
            }}
          >
            <Plus size={14} /> Draft Policy
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>POLICY</th><th>OWNER</th><th>FRAMEWORKS</th><th>ATTESTATION</th><th>NEXT REVIEW</th><th>STATUS</th><th>ACTION</th></tr>
            </thead>
            <tbody>
              {platform.policies.map((pol) => (
                <tr key={pol.id}>
                  <td><b className="record-key">{pol.id} ({pol.version})</b><small>{pol.title}</small></td>
                  <td>{pol.owner}</td>
                  <td>{pol.frameworks.join(', ')}</td>
                  <td className="tabular-nums">{pol.attestationPct}%</td>
                  <td className="tabular-nums">{pol.nextReview}</td>
                  <td><span className={`status-pill ${pol.status === 'PUBLISHED' ? 'approved' : 'pending_approval'}`}>{pol.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  <td>
                    {pol.status !== 'PUBLISHED' && (
                      <button
                        type="button"
                        className="btn-inline primary"
                        disabled={busyId === pol.id}
                        onClick={async () => {
                          setBusyId(pol.id);
                          await advancePolicy(pol.id);
                          await onReload();
                          setBusyId(null);
                        }}
                      >
                        {pol.status === 'DRAFT' ? 'Submit Review' : 'Publish'}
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

export function ControlLibraryView({
  platform,
  onReload,
  onNavigate,
}: {
  platform: PlatformStateData;
  onReload: () => Promise<void>;
  onNavigate: (view: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="Regulatory Compliance" insights={platform.aiInsights} onNavigate={onNavigate} />
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3><Shield size={16} /> Reusable Multi-Framework Control Library &amp; Automated Testing</h3>
            <p>Each control satisfies NBE, INSA, SWIFT CSP, ISO 27001, NIST CSF, SP 800-53, CIS, PCI-DSS, COBIT, ITIL &amp; GDPR simultaneously</p>
          </div>
          <button type="button" className="btn-inline" onClick={() => onNavigate('COMPLIANCE')}>11 Frameworks Matrix</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>CONTROL ID</th><th>CONTROL REQUIREMENT</th><th>MAPPED FRAMEWORKS</th><th>EFFECTIVENESS</th><th>LAST RESULT</th><th>ACTION</th></tr>
            </thead>
            <tbody>
              {platform.controlLibrary.map((c) => (
                <tr key={c.id}>
                  <td><b className="record-key">{c.id}</b><small>{c.owner}</small></td>
                  <td><b>{c.title}</b><small>{c.automatedCheck ? 'Automated Telemetry Check' : 'Manual Evidence Review'}</small></td>
                  <td>{c.frameworks.join(' · ')}</td>
                  <td className="tabular-nums"><b>{c.effectivenessPct}%</b></td>
                  <td><span className={`status-pill ${c.lastResult === 'PASS' ? 'approved' : 'pending_approval'}`}>{c.lastResult}</span></td>
                  <td>
                    <button
                      type="button"
                      className="btn-inline primary"
                      disabled={busyId === c.id}
                      onClick={async () => {
                        setBusyId(c.id);
                        await testControl(c.id);
                        await onReload();
                        setBusyId(null);
                      }}
                    >
                      Run Test
                    </button>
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

export function RegulatoryCalendarView({
  platform,
  onReload,
  onNavigate,
}: {
  platform: PlatformStateData;
  onReload: () => Promise<void>;
  onNavigate: (view: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="Audit & Evidence" insights={platform.aiInsights} onNavigate={onNavigate} />
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3><CalendarClock size={16} /> Regulatory Deadlines &amp; Recurring Assessment Calendar</h3>
            <p>Central bank filings, SWIFT CSP attestations, PCI scans &amp; critical resilience audits</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>OBLIGATION</th><th>FRAMEWORK</th><th>DUE DATE</th><th>OWNER</th><th>STATUS</th><th>ACTION</th></tr></thead>
            <tbody>
              {platform.regulatoryCalendar.map((item) => (
                <tr key={item.id}>
                  <td><b className="record-key">{item.id}</b><small>{item.title}</small></td>
                  <td>{item.framework}</td>
                  <td className="tabular-nums">{item.dueDate}</td>
                  <td>{item.owner}</td>
                  <td><span className={`status-pill ${item.status === 'COMPLETED' ? 'approved' : 'pending_approval'}`}>{item.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  <td>
                    {item.status !== 'COMPLETED' && (
                      <button
                        type="button"
                        className="btn-inline primary"
                        disabled={busyId === item.id}
                        onClick={async () => {
                          setBusyId(item.id);
                          await completeCalendarItem(item.id);
                          await onReload();
                          setBusyId(null);
                        }}
                      >
                        Mark Complete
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
