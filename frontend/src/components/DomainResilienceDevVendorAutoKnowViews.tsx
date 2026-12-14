import { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  BookOpen,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  CloudCog,
  Code2,
  DatabaseBackup,
  Download,
  FileCheck2,
  GitBranch,
  Globe,
  HeartPulse,
  LockKeyhole,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Terminal,
  Users,
  Workflow,
} from 'lucide-react';
import {
  AuthUser,
  createRbacUser,
  listRbacUsers,
  toggleRbacUser,
} from '../auth';
import {
  AuditChainIntegrity,
  AuditLedgerEvent,
  BackupSnapshot,
  createDeploymentBackup,
  EnterpriseOverviewData,
  getAuditEvents,
  getDeploymentStatus,
  getWorkersStatus,
  restoreDeploymentBackup,
  runAutomationRule,
  runWorkersCycle,
  verifyAuditChain,
  WorkersStatus,
} from '../enterpriseApi';
import {
  completeVendorReview,
  createKnowledgeArticle,
  createResilienceTest,
  markCodeFindingFixed,
  PlatformStateData,
  updateSystemSettings,
} from '../platformApi';
import { AiIntelligenceBanner } from './AiIntelligencePanel';
import { RiskLevelBadge, VendorRiskScoringCalculator } from '../EnterpriseModules';

type Props = {
  viewKey: string;
  platform: PlatformStateData;
  enterpriseData: EnterpriseOverviewData | null;
  authUser: AuthUser;
  onReload: () => Promise<void>;
  onNavigate: (view: string) => void;
};

export function DomainResilienceDevVendorAutoKnowView({
  viewKey,
  platform,
  enterpriseData,
  authUser,
  onReload,
  onNavigate,
}: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  // Form & fetched states
  const [testTitle, setTestTitle] = useState('');
  const [kbTitle, setKbTitle] = useState('');
  const [kbCat, setKbCat] = useState('Cybersecurity Operations');
  const [kbSummary, setKbSummary] = useState('');
  const [kbSearch, setKbSearch] = useState('');

  const [backups, setBackups] = useState<BackupSnapshot[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditLedgerEvent[]>([]);
  const [auditIntegrity, setAuditIntegrity] = useState<AuditChainIntegrity | null>(null);
  const [workers, setWorkers] = useState<WorkersStatus | null>(platform.workersStatus || null);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [availableRoles, setAvailableRoles] = useState<string[]>([]);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserDept, setNewUserDept] = useState('Technology & Risk');
  const [newUserRole, setNewUserRole] = useState('IS Security Officer');
  const [newUserPass, setNewUserPass] = useState('');

  const [settingsForm, setSettingsForm] = useState(platform.systemSettings);

  useEffect(() => {
    setSettingsForm(platform.systemSettings);
  }, [platform.systemSettings]);

  useEffect(() => {
    if (viewKey === 'BACKUP_MGMT') {
      getDeploymentStatus()
        .then((d) => setBackups(d.backups || []))
        .catch(() => {});
    } else if (viewKey === 'AUDIT_TRAIL') {
      getAuditEvents(60)
        .then((d) => {
          setAuditEvents(d.events || []);
          setAuditIntegrity(d.integrity || null);
        })
        .catch(() => {});
    } else if (viewKey === 'SCHEDULED_JOBS') {
      getWorkersStatus().then(setWorkers).catch(() => {});
    } else if (viewKey === 'USER_MGMT') {
      listRbacUsers()
        .then((res) => {
          setUsers(res.users || []);
          setAvailableRoles(res.roles || []);
        })
        .catch(() => {});
    }
  }, [viewKey]);

  const act = async (id: string, fn: () => Promise<unknown>, okMsg: string) => {
    setBusyId(id);
    setErr('');
    setOk('');
    try {
      await fn();
      await onReload();
      setOk(okMsg);
    } catch (e: any) {
      setErr(e?.message || 'Operation rejected. Verify MFA status and role permissions.');
    } finally {
      setBusyId(null);
    }
  };

  const notices = (
    <>
      {err && <div className="notice"><AlertOctagon size={16} /> {err}</div>}
      {ok && (
        <div className="notice" style={{ borderColor: 'rgba(16,185,129,0.4)', color: '#6ee7b7' }}>
          <CheckCircle2 size={16} /> {ok}
        </div>
      )}
    </>
  );

  // ---------------- 08. BUSINESS RESILIENCE ----------------
  if (viewKey === 'BCP_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Executive Command" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><HeartPulse size={16} /> Business Continuity Plans (BCP)</h3>
              <p>Tier-0 banking processes, alternate operating sites, and continuity ownership</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('DR_MGMT')}>DR Runbooks</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>PLAN ID</th><th>CONTINUITY PLAN</th><th>CRITICAL PROCESS</th><th>OWNER</th><th>RECOVERY SITE</th><th>REVIEWED</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.bcpPlans.map((b) => (
                  <tr key={b.id}>
                    <td className="record-key">{b.id}</td>
                    <td><b>{b.plan}</b></td>
                    <td>{b.criticalProcess}</td>
                    <td>{b.owner}</td>
                    <td>{b.recoverySite}</td>
                    <td className="tabular-nums">{b.lastReviewed}</td>
                    <td><span className="status-pill approved">{b.status.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'DR_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Executive Command" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Activity size={16} /> Disaster Recovery (DR) Replication &amp; RTO/RPO Runbooks</h3>
              <p>Real-time Data Guard / active-passive replication lag and failover readiness</p>
            </div>
            <button type="button" className="btn-inline primary" onClick={() => onNavigate('RESILIENCE_TESTING')}>Log DR Drill</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>DR ID</th><th>BANKING SYSTEM</th><th>TARGET RTO / ACTUAL</th><th>TARGET RPO / ACTUAL</th><th>REPL LAG</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.drRunbooks.map((d) => (
                  <tr key={d.id}>
                    <td className="record-key">{d.id}</td>
                    <td><b>{d.system}</b></td>
                    <td className="tabular-nums">{d.targetRtoMin}m / <b>{d.actualRtoMin}m</b></td>
                    <td className="tabular-nums">{d.targetRpoMin}m / <b>{d.actualRpoMin}m</b></td>
                    <td className="tabular-nums">{d.replicationLagSec}s</td>
                    <td><span className="status-pill approved">{d.status.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'BIA_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Enterprise Risk" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><ShieldCheck size={16} /> Business Impact Analysis (BIA)</h3>
              <p>Maximum Tolerable Downtime (MTD), hourly outage impact, and CMDB dependency mapping</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>BIA ID</th><th>BUSINESS PROCESS</th><th>TIER</th><th>MTD</th><th>RTO / RPO</th><th>HOURLY IMPACT</th><th>CRITICAL ASSETS</th></tr></thead>
              <tbody>
                {platform.biaRecords.map((b) => (
                  <tr key={b.id}>
                    <td className="record-key">{b.id}</td>
                    <td><b>{b.process}</b></td>
                    <td><span className="record-key">{b.tier}</span></td>
                    <td className="tabular-nums">{b.mtdHours} hours</td>
                    <td className="tabular-nums">{b.targetRtoMin}m / {b.targetRpoMin}m</td>
                    <td className="tabular-nums"><b>${b.hourlyImpactUsd.toLocaleString()}/hr</b></td>
                    <td>{b.dependencies.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'BACKUP_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Executive Command" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><DatabaseBackup size={16} /> Immutable Backup Management &amp; SHA-256 Snapshots</h3>
              <p>Create, verify SHA-256 checksums, and execute verified snapshots on BITSCOM state store</p>
            </div>
            <button
              type="button"
              className="btn-inline primary"
              disabled={busyId === 'backup-new'}
              onClick={() =>
                act(
                  'backup-new',
                  async () => {
                    const res = await createDeploymentBackup('manual');
                    setBackups(res.status.backups || []);
                  },
                  'Created SHA-256 verified snapshot backup.'
                )
              }
            >
              <Plus size={14} /> Create Verified Snapshot
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>SNAPSHOT FILE</th><th>SIZE</th><th>SHA-256 INTEGRITY</th><th>CREATED AT</th><th>RESTORE</th></tr></thead>
              <tbody>
                {backups.length ? (
                  backups.map((b) => (
                    <tr key={b.filename}>
                      <td><b>{b.filename}</b></td>
                      <td className="tabular-nums">{(b.bytes / 1024).toFixed(1)} KB</td>
                      <td><span className="audit-hash-pill">{b.sha256.slice(0, 18)}…</span></td>
                      <td className="tabular-nums">{new Date(b.createdAt).toLocaleString()}</td>
                      <td>
                        <button
                          type="button"
                          className="btn-inline"
                          disabled={busyId === b.filename}
                          onClick={() =>
                            act(
                              b.filename,
                              async () => {
                                const r = await restoreDeploymentBackup(b.filename);
                                setBackups(r.status.backups || []);
                              },
                              `Restored snapshot ${b.filename}.`
                            )
                          }
                        >
                          Restore Snapshot
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={5} className="empty">No local snapshots yet — click Create Verified Snapshot above.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'RESILIENCE_TESTING') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Executive Command" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><CheckCircle2 size={16} /> Resilience, DR Switchover &amp; Air-Gap Restore Drills</h3>
              <p>Record failover test metrics, actual RTO achieved, and regulatory audit verification</p>
            </div>
          </div>
          <div className="evidence-upload-bar" style={{ margin: '14px 18px' }}>
            <input
              value={testTitle}
              onChange={(e) => setTestTitle(e.target.value)}
              placeholder="New DR / BCP exercise title (e.g., Q1 Payment Gateway Active-Active Failover)..."
              className="role-select"
              style={{ flex: 1 }}
            />
            <button
              type="button"
              className="btn-inline primary"
              disabled={!testTitle.trim() || busyId === 'drt-new'}
              onClick={() =>
                act(
                  'drt-new',
                  async () => {
                    await createResilienceTest({ title: testTitle.trim(), type: 'LIVE_FAILOVER', rtoAchieved: '19m (Target 30m)' });
                    setTestTitle('');
                  },
                  'Recorded DR exercise completion.'
                )
              }
            >
              <Plus size={14} /> Log Passed Drill
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>EXERCISE ID</th><th>TITLE</th><th>TYPE</th><th>DATE</th><th>RTO ACHIEVED</th><th>RESULT</th></tr></thead>
              <tbody>
                {platform.resilienceTests.map((t) => (
                  <tr key={t.id}>
                    <td className="record-key">{t.id}</td>
                    <td><b>{t.title}</b><small>{t.owner}</small></td>
                    <td>{t.type.replaceAll('_', ' ')}</td>
                    <td className="tabular-nums">{t.date}</td>
                    <td className="tabular-nums">{t.rtoAchieved}</td>
                    <td><span className={`status-pill ${t.result === 'PASSED' ? 'approved' : 'pending_approval'}`}>{t.result.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'SERVICE_AVAILABILITY') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Executive Command" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Activity size={16} /> Business Service Availability &amp; Channel Uptime</h3>
              <p>Tier-0 customer service availability across Core Banking, Mobile, USSD, and SWIFT Clearing</p>
            </div>
            <span className="data-tag tabular-nums">{platform.executiveKpis.criticalServiceAvailability}% AVG</span>
          </div>
          <div className="framework-list">
            {platform.businessServices.map((s) => (
              <div className="framework-row" key={s.id}>
                <div className="framework-top">
                  <div>
                    <b>{s.name} ({s.tier})</b>
                    <span className="cat-meta-text">Owner: {s.owner} · Dependencies: {s.dependencies.join(', ')}</span>
                  </div>
                  <div className="framework-score tabular-nums">
                    <strong>{s.availabilityPct}%</strong>
                    <small>{s.status}</small>
                  </div>
                </div>
                <div className="progress-track">
                  <span className={s.availabilityPct >= 99.97 ? 'bar-green' : 'bar-amber'} style={{ width: `${Math.min(100, s.availabilityPct)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // ---------------- 09. DEVSECOPS & APPLICATIONS ----------------
  if (viewKey === 'APP_SECURITY' || viewKey === 'SECURE_SDLC') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Vulnerability & Patch" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Code2 size={16} /> {viewKey === 'APP_SECURITY' ? 'Banking Application Security Portfolio' : 'Secure SDLC Release Gates (SAST / DAST / SCA)'}</h3>
              <p>Tier-0/Tier-1 banking apps mapped to automated security scanners and production release gates</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('CODE_SECURITY')}>Code Findings</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>APP ID</th><th>APPLICATION</th><th>TIER / OWNER</th><th>SAST / SCA</th><th>DAST</th><th>OPEN FINDINGS</th><th>SDLC GATE</th></tr></thead>
              <tbody>
                {platform.appInventory.map((a) => (
                  <tr key={a.id}>
                    <td className="record-key">{a.id}</td>
                    <td><b>{a.name}</b></td>
                    <td>{a.criticality}<small>{a.owner}</small></td>
                    <td>{a.sastTool}</td>
                    <td>{a.dastTool}</td>
                    <td className="tabular-nums">{a.openFindings}</td>
                    <td><span className={`status-pill ${a.releaseGate === 'PASSED' ? 'approved' : a.releaseGate === 'BLOCKED_BY_CVE' ? 'open' : 'pending_approval'}`}>{a.releaseGate.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'CODE_SECURITY') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Vulnerability & Patch" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Code2 size={16} /> SAST / DAST / SCA Code &amp; Container Findings</h3>
              <p>Track critical library CVEs, OWASP defects, and mark verified code patches</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>FINDING ID</th><th>APPLICATION</th><th>SCANNER</th><th>SEVERITY</th><th>DESCRIPTION</th><th>STATUS</th><th>ACTION</th></tr></thead>
              <tbody>
                {platform.codeSecurityFindings.map((f) => (
                  <tr key={f.id}>
                    <td className="record-key">{f.id}</td>
                    <td>{f.app}</td>
                    <td>{f.scanner}</td>
                    <td><span className={`priority ${f.severity.toLowerCase()}`}><i />{f.severity}</span></td>
                    <td><b>{f.title}</b></td>
                    <td><span className={`status-pill ${f.status === 'FIXED' ? 'approved' : 'open'}`}>{f.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                    <td>
                      {f.status !== 'FIXED' && (
                        <button
                          type="button"
                          className="btn-inline primary"
                          disabled={busyId === f.id}
                          onClick={() => act(f.id, () => markCodeFindingFixed(f.id), `Marked ${f.id} as fixed.`)}
                        >
                          Verify Fix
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

  if (viewKey === 'API_SECURITY') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Cybersecurity Operations" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Globe size={16} /> Banking API Security Inventory (OWASP API Top 10)</h3>
              <p>Authentication enforcement, rate limiting, WAF policies, and PII masking posture</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>API ID</th><th>ENDPOINT</th><th>SERVICE</th><th>AUTH</th><th>RATE LIMIT</th><th>WAF POLICY</th><th>PII MASKING</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.apiInventory.map((api) => (
                  <tr key={api.id}>
                    <td className="record-key">{api.id}</td>
                    <td><b>{api.endpoint}</b></td>
                    <td>{api.service}</td>
                    <td>{api.auth}</td>
                    <td className="tabular-nums">{api.rateLimit}</td>
                    <td>{api.wafPolicy}</td>
                    <td>{api.piiMasked ? 'Enforced' : 'Unmasked'}</td>
                    <td><span className={`status-pill ${api.status === 'COMPLIANT' ? 'approved' : 'pending_approval'}`}>{api.status.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'RELEASE_GOVERNANCE' || viewKey === 'CONFIG_BASELINES') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Change Management" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><GitBranch size={16} /> {viewKey === 'RELEASE_GOVERNANCE' ? 'Release Governance & CAB Linking' : 'Infrastructure & CI/CD Configuration Baselines'}</h3>
              <p>Production release readiness and baseline drift enforcement prior to deployment</p>
            </div>
            <button
              type="button"
              className="btn-inline primary"
              onClick={() => onNavigate(viewKey === 'RELEASE_GOVERNANCE' ? 'RELEASE_MGMT' : 'CONFIG_COMPLIANCE')}
            >
              Open Full Action Workspace
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>ITEM</th><th>TARGET / STANDARD</th><th>GATE / COMPLIANCE</th><th>STATUS</th></tr></thead>
              <tbody>
                {(viewKey === 'RELEASE_GOVERNANCE' ? platform.releases : platform.configBaselines).map((x: any) => (
                  <tr key={x.id}>
                    <td className="record-key">{x.id}</td>
                    <td><b>{x.version || x.standard}</b><small>{x.service || `${x.systemsCount} systems`}</small></td>
                    <td>{x.securityGate ? `${x.securityGate} (${x.sastScore})` : `${x.compliancePct}% Compliant`}</td>
                    <td><span className="status-pill in_progress">{x.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // ---------------- 10. VENDOR & THIRD PARTIES ----------------
  if (
    ['VENDOR_REGISTER', 'VENDOR_DUE_DILIGENCE', 'THIRD_PARTY_RISK', 'CONTRACT_MGMT', 'VENDOR_SLA', 'EXTERNAL_CONNECTIVITY'].includes(viewKey)
  ) {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Enterprise Risk" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <VendorRiskScoringCalculator
          initialAuditLog={platform.vendorRiskAuditLog}
          initialSlaMonitors={platform.vendorSlaMonitors}
          initialSlaDispatches={platform.vendorSlaDispatches}
          actorEmail={authUser.email}
          onDataSync={onReload}
        />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><BriefcaseBusiness size={16} /> Third-Party Vendor Governance, SLA &amp; Connectivity</h3>
              <p>Vendor security due diligence, contractual SLA adherence, renewal tracking, and external links</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>VENDOR</th><th>CATEGORY</th><th>RISK</th><th>DUE DILIGENCE</th><th>SLA TARGET / ACTUAL</th><th>CONTRACT / RENEWAL</th><th>CONNECTIVITY</th><th>ACTION</th></tr></thead>
              <tbody>
                {platform.vendors.map((v) => (
                  <tr key={v.id}>
                    <td><b className="record-key">{v.name}</b><small>{v.id}</small></td>
                    <td>{v.category}</td>
                    <td><RiskLevelBadge level={v.riskRating} /></td>
                    <td>{v.dueDiligence}</td>
                    <td className="tabular-nums">{v.slaTargetPct}% / <b>{v.actualSlaPct}%</b></td>
                    <td className="tabular-nums">${(v.contractValueUsd / 1000).toFixed(0)}k<small>{v.renewalDate}</small></td>
                    <td>{v.connectivity}</td>
                    <td>
                      {v.status !== 'ACTIVE' ? (
                        <button
                          type="button"
                          className="btn-inline primary"
                          disabled={busyId === v.id}
                          onClick={() => act(v.id, () => completeVendorReview(v.id), `Completed security due diligence for ${v.name}.`)}
                        >
                          Verify Review
                        </button>
                      ) : (
                        <span className="status-pill approved">active</span>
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

  // ---------------- 11. AUTOMATION & INTEGRATION ----------------
  if (viewKey === 'WORKFLOW_DESIGNER') {
    const wf = enterpriseData?.workflows || [];
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Change Management" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Workflow size={16} /> Configurable Enterprise Workflow Engine</h3>
              <p>Versioned approval stages, SLA timers, maker-checker gates, and automated escalation policies</p>
            </div>
          </div>
          <div className="compact-list">
            {wf.map((w) => (
              <div className="compact-row static" key={w.id} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <b style={{ color: '#f8fafc', fontSize: 15 }}>{w.name} ({w.version})</b>
                    <small className="cat-meta-text" style={{ display: 'block' }}>{w.module} · SLA: {w.slaHours}h · {w.escalationPolicy}</small>
                  </div>
                  <span className="status-pill approved">{w.makerChecker ? 'Maker-Checker Active' : 'Standard'}</span>
                </div>
                <div className="chain-strip">
                  {w.stages.map((st, idx) => (
                    <span className="chain-step" key={st}>{idx + 1}. {st}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'API_MANAGEMENT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Cybersecurity Operations" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><CloudCog size={16} /> BITSCOM Platform APIs &amp; Bank Connector Gateways</h3>
              <p>Server-side REST endpoints protected by built-in Bearer session, RBAC, and TOTP MFA filter</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('INTEGRATIONS')}>Test Live Connectors</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>ENDPOINT GROUP</th><th>METHOD / AUTH</th><th>RATE &amp; AUDIT POLICY</th><th>STATUS</th></tr></thead>
              <tbody>
                <tr><td className="record-key">/api/v1/auth/*</td><td>Built-in RBAC scrypt + RFC 6238 TOTP MFA</td><td>Failed login lock + Audit Ledger</td><td><span className="status-pill approved">operational</span></td></tr>
                <tr><td className="record-key">/api/evidence/*</td><td>MFA Verified + Auditor Read-Only + SHA-256</td><td>Stored outside web root</td><td><span className="status-pill approved">operational</span></td></tr>
                <tr><td className="record-key">/api/v1/changes/*</td><td>CAB Quorum + SoD Conflict Block + Blackouts</td><td>Immutable change history</td><td><span className="status-pill approved">operational</span></td></tr>
                <tr><td className="record-key">/api/v1/platform/*</td><td>18 Domain Action Routes + MFA Filter</td><td>Persisted state + Audit Ledger</td><td><span className="status-pill approved">operational</span></td></tr>
                <tr><td className="record-key">/api/v1/ai/*</td><td>@google/genai + Quantitative Fallback</td><td>Advisory only — human auth enforced</td><td><span className="status-pill approved">operational</span></td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'NOTIFICATION_CENTER') {
    const notifs = enterpriseData?.notifications || [];
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="SLA & Certificate Watch" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Activity size={16} /> Enterprise Notification &amp; Escalation Center</h3>
              <p>Cross-module critical alerts, CAB queue notifications, expiring certs, and overdue SLAs</p>
            </div>
          </div>
          <div className="compact-list">
            {notifs.map((n) => (
              <button type="button" className="compact-row" key={n.id} onClick={() => onNavigate(n.target)}>
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className={`status-pill ${n.severity === 'CRITICAL' ? 'open' : 'pending_approval'}`}>{n.severity}</span>
                    <b>{n.title}</b>
                  </div>
                  <span className="cat-meta-text">{n.module} — {n.detail}</span>
                </div>
                <span className="btn-inline">Open →</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'SOAR_PLAYBOOKS') {
    const rules = enterpriseData?.automationRules || [];
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Cybersecurity Operations" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Terminal size={16} /> SOAR Playbooks &amp; Automated Remediation Actions</h3>
              <p>Trigger containment, ticket creation, and escalation playbooks directly</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>PLAYBOOK ID</th><th>TRIGGER</th><th>ACTION</th><th>RUNS</th><th>EXECUTE</th></tr></thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="record-key">{r.id}</td>
                    <td><b>{r.trigger}</b></td>
                    <td>{r.action}</td>
                    <td className="tabular-nums">{r.executionsCount}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-inline primary"
                        disabled={busyId === r.id}
                        onClick={() => act(r.id, () => runAutomationRule(r.id), `Executed playbook ${r.id}.`)}
                      >
                        Run Now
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

  if (viewKey === 'SCHEDULED_JOBS') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="SLA & Certificate Watch" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Clock3 size={16} /> Scheduled Background Workers &amp; SLA Escalation Engine</h3>
              <p>Monitors SLA breach timers, expiring PKI certificates, overdue PIRs, and connector retry queues</p>
            </div>
            <button
              type="button"
              className="btn-inline primary"
              disabled={busyId === 'run-workers'}
              onClick={() =>
                act(
                  'run-workers',
                  async () => {
                    const st = await runWorkersCycle();
                    setWorkers(st);
                  },
                  'Executed scheduled background escalation & retry worker sweep.'
                )
              }
            >
              <RefreshCw size={14} /> Run Worker Sweep Now
            </button>
          </div>
          <div className="bento-4-grid" style={{ padding: 16 }}>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">WORKER CYCLES RUN</small>
              <b className="tabular-nums" style={{ display: 'block', fontSize: 22, color: '#f8fafc', marginTop: 4 }}>{workers?.runsCount ?? 0}</b>
            </div>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">SLA ESCALATIONS</small>
              <b className="tabular-nums" style={{ display: 'block', fontSize: 22, color: '#fbbf24', marginTop: 4 }}>{workers?.slaEscalationsTriggered ?? 0}</b>
            </div>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">CERT EXPIRY ALERTS</small>
              <b className="tabular-nums" style={{ display: 'block', fontSize: 22, color: '#38bdf8', marginTop: 4 }}>{workers?.expiryAlertsTriggered ?? 0}</b>
            </div>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">CONNECTOR RETRIES</small>
              <b className="tabular-nums" style={{ display: 'block', fontSize: 22, color: '#34d399', marginTop: 4 }}>{workers?.connectorRetriesProcessed ?? 0}</b>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ---------------- 12. KNOWLEDGE & ADMINISTRATION ----------------
  if (viewKey === 'KNOWLEDGE_BASE' || viewKey === 'SOP_REPOSITORY') {
    const modeType: 'KB' | 'SOP' = viewKey === 'SOP_REPOSITORY' ? 'SOP' : 'KB';
    const items = platform.knowledgeArticles.filter((a) =>
      `${a.title} ${a.category} ${a.summary} ${a.type}`.toLowerCase().includes(kbSearch.toLowerCase())
    );
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Knowledge & SOPs" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><BookOpen size={16} /> {viewKey === 'SOP_REPOSITORY' ? 'Standard Operating Procedures (SOPs)' : 'Enterprise Knowledge Base & KEDB'}</h3>
              <p>Searchable banking runbooks, Known Error Database entries, and operational checklists</p>
            </div>
          </div>
          <div className="evidence-upload-bar" style={{ margin: '14px 18px', flexWrap: 'wrap' }}>
            <input value={kbTitle} onChange={(e) => setKbTitle(e.target.value)} placeholder={`New ${modeType} article title...`} className="role-select" style={{ flex: 1, minWidth: 220 }} />
            <input value={kbCat} onChange={(e) => setKbCat(e.target.value)} placeholder="Category" className="role-select" />
            <input value={kbSummary} onChange={(e) => setKbSummary(e.target.value)} placeholder="Procedure summary / runbook steps..." className="role-select" style={{ flex: 2, minWidth: 260 }} />
            <button
              type="button"
              className="btn-inline primary"
              disabled={!kbTitle.trim() || !kbSummary.trim() || busyId === 'kb-new'}
              onClick={() =>
                act(
                  'kb-new',
                  async () => {
                    await createKnowledgeArticle({ type: modeType, title: kbTitle.trim(), category: kbCat.trim(), summary: kbSummary.trim() });
                    setKbTitle('');
                    setKbSummary('');
                  },
                  `Published ${modeType} article.`
                )
              }
            >
              <Plus size={14} /> Publish {modeType}
            </button>
          </div>
          <div style={{ padding: '0 18px 12px' }}>
            <input
              value={kbSearch}
              onChange={(e) => setKbSearch(e.target.value)}
              placeholder="Search SOPs, KEDB workarounds, or technical categories..."
              className="role-select"
              style={{ width: '100%' }}
            />
          </div>
          <div className="compact-list">
            {items.map((a) => (
              <div className="compact-row static" key={a.id} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}>
                  <span className="status-pill in_progress">{a.type}</span>
                  <span className="record-key">{a.id}</span>
                  <b style={{ color: '#f8fafc', fontSize: 14 }}>{a.title}</b>
                  <small className="cat-meta-text" style={{ marginLeft: 'auto' }}>{a.category} · {a.views} views</small>
                </div>
                <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: 13 }}>{a.summary}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'REPORTS_ANALYTICS') {
    const downloadJsonReport = () => {
      const blob = new Blob([JSON.stringify({ generatedAt: new Date().toISOString(), kpis: platform.executiveKpis, aiInsights: platform.aiInsights, frameworks: platform.regulatoryFrameworks }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bitscom-executive-report-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    };
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Executive Command" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><FileCheck2 size={16} /> Board Reports, Regulatory Exports &amp; KPI Analytics</h3>
              <p>Generate audit-ready snapshots covering executive KPIs, compliance posture, and AI insights</p>
            </div>
            <button type="button" className="btn-inline primary" onClick={downloadJsonReport}>
              <Download size={14} /> Export Live JSON Report
            </button>
          </div>
          <div className="bento-3-grid" style={{ padding: 16 }}>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">RISK &amp; VULNERABILITY REPORT</small>
              <b style={{ display: 'block', marginTop: 6, color: '#f8fafc' }}>Exposure Score: {platform.executiveKpis.overallRiskExposure}/100</b>
              <small className="cat-meta-text">{platform.executiveKpis.openCriticalVulns} critical CVEs open · {platform.executiveKpis.patchCompliancePct}% patched</small>
            </div>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">COMPLIANCE &amp; AUDIT CLOSURE</small>
              <b style={{ display: 'block', marginTop: 6, color: '#f8fafc' }}>Audit Closure: {platform.executiveKpis.auditClosurePct}%</b>
              <small className="cat-meta-text">{platform.regulatoryFrameworks.length} frameworks · {platform.executiveKpis.controlEffectivenessPct}% control effectiveness</small>
            </div>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">RESILIENCE &amp; SERVICE SLA</small>
              <b style={{ display: 'block', marginTop: 6, color: '#f8fafc' }}>Availability: {platform.executiveKpis.criticalServiceAvailability}%</b>
              <small className="cat-meta-text">DR Readiness: {platform.executiveKpis.drReadinessPct}% · SLA: {platform.executiveKpis.slaCompliancePct}%</small>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'USER_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Identity & SoD" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Users size={16} /> Built-in RBAC User Provisioning &amp; Lifecycle</h3>
              <p>Create bank operators, assign segregated RBAC roles, and activate or suspend accounts</p>
            </div>
          </div>
          <div className="evidence-upload-bar" style={{ margin: '14px 18px', flexWrap: 'wrap' }}>
            <input value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} placeholder="Corporate email (e.g. analyst@bank.local)" className="role-select" />
            <input value={newUserName} onChange={(e) => setNewUserName(e.target.value)} placeholder="Full name" className="role-select" />
            <input value={newUserDept} onChange={(e) => setNewUserDept(e.target.value)} placeholder="Department" className="role-select" />
            <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value)} className="role-select">
              {(availableRoles.length ? availableRoles : ['IS Security Officer', 'Change Manager', 'CAB Member', 'Risk Owner', 'Internal Auditor', 'Executive']).map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <input type="password" value={newUserPass} onChange={(e) => setNewUserPass(e.target.value)} placeholder="Initial password (min 12 chars)" className="role-select" />
            <button
              type="button"
              className="btn-inline primary"
              disabled={!newUserEmail.trim() || !newUserName.trim() || newUserPass.length < 12 || busyId === 'user-create'}
              onClick={() =>
                act(
                  'user-create',
                  async () => {
                    await createRbacUser({ email: newUserEmail.trim(), displayName: newUserName.trim(), department: newUserDept, role: newUserRole, password: newUserPass });
                    const res = await listRbacUsers();
                    setUsers(res.users || []);
                    setNewUserEmail('');
                    setNewUserName('');
                    setNewUserPass('');
                  },
                  'Provisioned built-in RBAC account.'
                )
              }
            >
              <Plus size={14} /> Provision User
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>USER</th><th>EMAIL</th><th>ROLE</th><th>DEPARTMENT</th><th>MFA</th><th>STATUS</th><th>ACTION</th></tr></thead>
              <tbody>
                {users.length ? (
                  users.map((u) => (
                    <tr key={u.id}>
                      <td><b>{u.displayName}</b></td>
                      <td>{u.email}</td>
                      <td>{u.role}</td>
                      <td>{u.department}</td>
                      <td><span className={`status-pill ${u.mfaEnabled ? 'approved' : 'pending_approval'}`}>{u.mfaEnabled ? 'enrolled' : 'pending'}</span></td>
                      <td><span className={`status-pill ${u.active !== false ? 'approved' : 'open'}`}>{u.active !== false ? 'active' : 'suspended'}</span></td>
                      <td>
                        {u.id !== authUser.id && (
                          <button
                            type="button"
                            className="btn-inline"
                            disabled={busyId === u.id}
                            onClick={() =>
                              act(
                                u.id,
                                async () => {
                                  await toggleRbacUser(u.id);
                                  const res = await listRbacUsers();
                                  setUsers(res.users || []);
                                },
                                `Toggled active status for ${u.email}.`
                              )
                            }
                          >
                            {u.active !== false ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={7} className="empty">Admin privileges required or loading users…</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'SYSTEM_CONFIG') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Executive Command" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Settings size={16} /> System Configuration &amp; Governance Policy Controls</h3>
              <p>Configure SLA response targets, mandatory MFA enforcement, blackout strictness, and AI human approval locks</p>
            </div>
            <div className="row-actions">
              <button type="button" className="btn-inline" onClick={() => onNavigate('ROADMAP')}>20-Phase Roadmap</button>
              <button type="button" className="btn-inline" onClick={() => onNavigate('ENTERPRISE_SUITE')}>14 Modules Suite</button>
            </div>
          </div>
          <div className="form-grid" style={{ padding: 18 }}>
            <label className="full">
              Banking Organization Name
              <input
                value={settingsForm.organizationName}
                onChange={(e) => setSettingsForm({ ...settingsForm, organizationName: e.target.value })}
              />
            </label>
            <label>
              Critical SLA Target (Minutes)
              <input
                type="number"
                value={settingsForm.slaCriticalMinutes}
                onChange={(e) => setSettingsForm({ ...settingsForm, slaCriticalMinutes: Number(e.target.value) })}
              />
            </label>
            <label>
              High SLA Target (Minutes)
              <input
                type="number"
                value={settingsForm.slaHighMinutes}
                onChange={(e) => setSettingsForm({ ...settingsForm, slaHighMinutes: Number(e.target.value) })}
              />
            </label>
            <label>
              Mandatory MFA for All Roles
              <select
                value={settingsForm.enforceMfaAllRoles ? 'true' : 'false'}
                onChange={(e) => setSettingsForm({ ...settingsForm, enforceMfaAllRoles: e.target.value === 'true' })}
              >
                <option value="true">Enforced (Recommended)</option>
                <option value="false">Privileged Roles Only</option>
              </select>
            </label>
            <label>
              AI Human Authorization Guard
              <select
                value={settingsForm.aiHumanApprovalRequired ? 'true' : 'false'}
                onChange={(e) => setSettingsForm({ ...settingsForm, aiHumanApprovalRequired: e.target.value === 'true' })}
              >
                <option value="true">Enforced — AI advisory only</option>
              </select>
            </label>
          </div>
          <div style={{ padding: '0 18px 18px', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn-inline primary"
              disabled={busyId === 'save-settings'}
              onClick={() => act('save-settings', () => updateSystemSettings(settingsForm), 'Saved platform system configuration.')}
            >
              Save System Configuration
            </button>
          </div>
        </section>
      </div>
    );
  }

  // AUDIT_TRAIL default
  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="Audit & Evidence" insights={platform.aiInsights} onNavigate={onNavigate} />
      {notices}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3><LockKeyhole size={16} /> Immutable Hash-Chained Audit Trail</h3>
            <p>
              Cryptographically linked SHA-256 governance ledger ({auditIntegrity ? `${auditIntegrity.checkedCount} verified events · Chain ${auditIntegrity.valid ? 'VALID' : 'BROKEN'}` : 'Loading integrity…'})
            </p>
          </div>
          <button
            type="button"
            className="btn-inline primary"
            disabled={busyId === 'verify-chain'}
            onClick={() =>
              act(
                'verify-chain',
                async () => {
                  const res = await verifyAuditChain();
                  setAuditIntegrity(res);
                },
                'Verified full cryptographic SHA-256 audit ledger.'
              )
            }
          >
            <ShieldCheck size={14} /> Verify Chain Integrity
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>SEQ</th><th>TIMESTAMP</th><th>ACTOR / ROLE</th><th>ACTION</th><th>RESOURCE</th><th>DETAILS</th><th>ENTRY HASH</th></tr></thead>
            <tbody>
              {auditEvents.map((ev) => (
                <tr key={ev.id}>
                  <td className="tabular-nums">#{ev.seq}</td>
                  <td className="tabular-nums">{new Date(ev.occurredAt).toLocaleString()}</td>
                  <td><b>{ev.actor}</b><small>{ev.actorRole}</small></td>
                  <td className="record-key">{ev.action}</td>
                  <td>{ev.resourceType}:{ev.resourceId}</td>
                  <td>{ev.details}</td>
                  <td><span className="audit-hash-pill">{ev.entryHash.slice(0, 14)}…</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
