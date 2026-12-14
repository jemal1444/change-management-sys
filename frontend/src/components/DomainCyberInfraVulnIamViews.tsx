import { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Boxes,
  CheckCircle2,
  Cpu,
  Database,
  FileWarning,
  Flame,
  Globe,
  HardDrive,
  KeyRound,
  LockKeyhole,
  Network,
  Radar,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Users,
  Wallet,
} from 'lucide-react';
import { AuthUser } from '../auth';
import {
  EnterpriseOverviewData,
  remediateVulnerability,
  runAutomationRule,
  toggleAutomationRule,
} from '../enterpriseApi';
import {
  blockThreatIndicator,
  certifyAccessCampaign,
  PlatformStateData,
  remediateConfigBaseline,
  rotatePamAccount,
  toggleIsolateEndpoint,
} from '../platformApi';
import { AiIntelligenceBanner } from './AiIntelligencePanel';

type BaseProps = {
  viewKey: string;
  platform: PlatformStateData;
  enterpriseData: EnterpriseOverviewData | null;
  authUser: AuthUser;
  onReload: () => Promise<void>;
  onNavigate: (view: string) => void;
};

export function DomainCyberInfraVulnIamView({
  viewKey,
  platform,
  enterpriseData,
  authUser,
  onReload,
  onNavigate,
}: BaseProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionOk, setActionOk] = useState('');

  const runAction = async (id: string, fn: () => Promise<unknown>, okMsg: string) => {
    setBusyId(id);
    setActionError('');
    setActionOk('');
    try {
      await fn();
      await onReload();
      setActionOk(okMsg);
    } catch (e: any) {
      setActionError(e?.message || 'Action blocked or failed. Ensure MFA is verified and permissions allow edits.');
    } finally {
      setBusyId(null);
    }
  };

  const statusNotice = (
    <>
      {actionError && (
        <div className="notice">
          <AlertOctagon size={16} /> {actionError}
        </div>
      )}
      {actionOk && (
        <div className="notice" style={{ borderColor: 'rgba(16,185,129,0.4)', color: '#6ee7b7' }}>
          <CheckCircle2 size={16} /> {actionOk}
        </div>
      )}
    </>
  );

  // ---------------- 04. CYBERSECURITY OPERATIONS ----------------
  if (viewKey === 'SIEM_MGMT') {
    const totalEps = platform.siemSources.reduce((s, x) => s + x.eps, 0);
    const total24h = platform.siemSources.reduce((s, x) => s + x.events24h, 0);
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Cybersecurity Operations" insights={platform.aiInsights} onNavigate={onNavigate} />
        {statusNotice}
        <div className="insight-grid">
          <div className="insight-card static-card">
            <div className="insight-icon cyan"><Radar size={18} /></div>
            <div className="insight-label">Ingest Throughput</div>
            <div className="insight-value tabular-nums">{totalEps.toLocaleString()} EPS</div>
            <div className="insight-detail">{platform.siemSources.length} active bank telemetry streams</div>
          </div>
          <div className="insight-card static-card">
            <div className="insight-icon blue"><Activity size={18} /></div>
            <div className="insight-label">24h Security Events</div>
            <div className="insight-value tabular-nums">{(total24h / 1_000_000).toFixed(2)}M</div>
            <div className="insight-detail">Normalized via FortiSIEM &amp; WAF</div>
          </div>
          <div className="insight-card static-card">
            <div className="insight-icon green"><ShieldCheck size={18} /></div>
            <div className="insight-label">Audit Ledger Forwarding</div>
            <div className="insight-value">{platform.systemSettings.siemForwardingActive ? 'LIVE' : 'PAUSED'}</div>
            <div className="insight-detail">SHA-256 tamper-evident stream</div>
          </div>
          <button type="button" className="insight-card" onClick={() => onNavigate('SECURITY_OPS')}>
            <div className="insight-icon amber"><Flame size={18} /></div>
            <div className="insight-label">Active SOC Alerts</div>
            <div className="insight-value tabular-nums">Open Triage</div>
            <div className="insight-detail">Switch to SOC Operations console</div>
          </button>
        </div>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Radar size={16} /> SIEM Log Collectors &amp; Telemetry Ingestion</h3>
              <p>Real-time firewall, WAF, database activity monitor, EDR, and BITSCOM RBAC audit feeds</p>
            </div>
            <span className="data-tag">TLS 1.3 INGEST</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>COLLECTOR ID</th><th>TELEMETRY SOURCE</th><th>TRANSPORT</th><th>EPS</th><th>24H VOLUME</th><th>LAST EVENT</th><th>STATUS</th></tr>
              </thead>
              <tbody>
                {platform.siemSources.map((s) => (
                  <tr key={s.id}>
                    <td className="record-key">{s.id}</td>
                    <td><b>{s.name}</b></td>
                    <td>{s.protocol}</td>
                    <td className="tabular-nums"><b>{s.eps.toLocaleString()}</b></td>
                    <td className="tabular-nums">{s.events24h.toLocaleString()}</td>
                    <td>{s.lastEvent}</td>
                    <td><span className="status-pill approved">{s.status.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'SOAR_AUTOMATION') {
    const rules = enterpriseData?.automationRules || [];
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Cybersecurity Operations" insights={platform.aiInsights} onNavigate={onNavigate} />
        {statusNotice}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Terminal size={16} /> SOAR Playbooks &amp; Automated Containment</h3>
              <p>Execute and toggle automated containment, patch escalation, and certificate renewal playbooks</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('INTEGRATIONS')}>
              Integration Hub
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>PLAYBOOK</th><th>TRIGGER CONDITION</th><th>AUTOMATED ACTION</th><th>EXECUTIONS</th><th>LAST RUN</th><th>STATE</th><th>CONTROLS</th></tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="record-key">{r.id}</td>
                    <td><b>{r.trigger}</b></td>
                    <td>{r.action}</td>
                    <td className="tabular-nums">{r.executionsCount}</td>
                    <td className="tabular-nums">{new Date(r.lastTriggered).toLocaleString()}</td>
                    <td><span className={`status-pill ${r.enabled ? 'approved' : 'open'}`}>{r.enabled ? 'enabled' : 'disabled'}</span></td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn-inline primary"
                          disabled={busyId === r.id}
                          onClick={() => runAction(r.id, () => runAutomationRule(r.id), `Executed SOAR playbook ${r.id}.`)}
                        >
                          Run Playbook
                        </button>
                        <button
                          type="button"
                          className="btn-inline"
                          disabled={busyId === `${r.id}-t`}
                          onClick={() => runAction(`${r.id}-t`, () => toggleAutomationRule(r.id), `Toggled ${r.id}.`)}
                        >
                          {r.enabled ? 'Pause' : 'Enable'}
                        </button>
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

  if (viewKey === 'THREAT_INTEL') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Cybersecurity Operations" insights={platform.aiInsights} onNavigate={onNavigate} />
        {statusNotice}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><ShieldAlert size={16} /> Banking Threat Intelligence &amp; Fraud Indicators (IOCs)</h3>
              <p>Track credential stuffing ASNs, banking trojans, SWIFT phishing domains, and push WAF/FW blocks</p>
            </div>
            <span className="data-tag">TLP FEED LIVE</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>IOC ID</th><th>INDICATOR</th><th>THREAT VECTOR</th><th>TARGET SERVICE</th><th>CONFIDENCE</th><th>FRAUD LINK</th><th>ENFORCEMENT</th><th>ACTION</th></tr>
              </thead>
              <tbody>
                {platform.threatIntel.map((t) => (
                  <tr key={t.id}>
                    <td className="record-key">{t.id}</td>
                    <td><b>{t.indicator}</b><small>{t.tlp}</small></td>
                    <td>{t.category}</td>
                    <td>{t.targetService}</td>
                    <td className="tabular-nums">{t.confidence}%</td>
                    <td>{t.fraudLinked ? <span className="status-pill open">Fraud Alert Linked</span> : 'Infra Only'}</td>
                    <td><span className={`status-pill ${t.actionStatus.includes('BLOCKED') ? 'approved' : 'pending_approval'}`}>{t.actionStatus.replaceAll('_', ' ').toLowerCase()}</span></td>
                    <td>
                      {!t.actionStatus.includes('BLOCKED') && (
                        <button
                          type="button"
                          className="btn-inline primary"
                          disabled={busyId === t.id}
                          onClick={() => runAction(t.id, () => blockThreatIndicator(t.id), `Enforced firewall/WAF block for ${t.indicator}.`)}
                        >
                          Enforce Block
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

  if (viewKey === 'SEC_INVESTIGATIONS') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Cybersecurity Operations" insights={platform.aiInsights} onNavigate={onNavigate} />
        {statusNotice}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><FileWarning size={16} /> Security Investigations &amp; Digital Forensics (DFIR)</h3>
              <p>Workflow 2: SIEM Alert → Investigation → Containment → Forensic Preservation → PIR Closure</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('EVIDENCE_VAULT')}>
              Open Evidence Vault
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>CASE ID</th><th>ALERT REF</th><th>INVESTIGATION TITLE</th><th>EXAMINER</th><th>EVIDENCE REF</th><th>STAGE</th><th>STATUS</th></tr>
              </thead>
              <tbody>
                {platform.forensicCases.map((fc) => (
                  <tr key={fc.id}>
                    <td className="record-key">{fc.id}</td>
                    <td className="record-key">{fc.alertId}</td>
                    <td><b>{fc.title}</b><small>{fc.summary}</small></td>
                    <td>{fc.examiner}</td>
                    <td className="record-key">{fc.custodianChain}</td>
                    <td className="tabular-nums">Step {fc.workflowStep}/13</td>
                    <td><span className="status-pill in_progress">{fc.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'SECURITY_AWARENESS') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Knowledge & SOPs" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Users size={16} /> Security Awareness, Phishing Simulations &amp; Secure Coding Training</h3>
              <p>Workforce cyber hygiene completion across bank tellers, SWIFT operators, and engineering teams</p>
            </div>
          </div>
          <div className="framework-list">
            {platform.awarenessCampaigns.map((c) => (
              <div className="framework-row" key={c.id}>
                <div className="framework-top">
                  <div>
                    <b>{c.name}</b>
                    <span className="cat-meta-text">{c.audience}</span>
                  </div>
                  <div className="framework-score tabular-nums">
                    <strong>{c.completionPct}% Complete</strong>
                    <small>Pass rate: {c.passRatePct}% · {c.status}</small>
                  </div>
                </div>
                <div className="progress-track">
                  <span className={c.completionPct >= 95 ? 'bar-green' : 'bar-cyan'} style={{ width: `${c.completionPct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // ---------------- 05. IT INFRASTRUCTURE ----------------
  if (viewKey === 'CMDB_GRAPH') {
    const assets = enterpriseData?.cmdbAssets || [];
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Executive Command" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Network size={16} /> Business Service Dependency Mapping (CMDB)</h3>
              <p>Tier-0 banking channels mapped to upstream/downstream infrastructure assets &amp; risk posture</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('ASSET')}>Asset Inventory</button>
          </div>
          <div className="bento-4-grid" style={{ padding: 16 }}>
            {platform.businessServices.map((svc) => (
              <div className="panel" key={svc.id} style={{ padding: 14, background: '#0b121e' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="record-key">{svc.tier}</span>
                  <span className={`status-pill ${svc.status === 'HEALTHY' ? 'approved' : 'pending_approval'}`}>
                    {svc.status.replaceAll('_', ' ').toLowerCase()}
                  </span>
                </div>
                <b style={{ display: 'block', color: '#f8fafc', fontSize: 15, marginBottom: 4 }}>{svc.name}</b>
                <small className="cat-meta-text" style={{ display: 'block', marginBottom: 10 }}>
                  Owner: {svc.owner} · Availability: <strong className="tabular-nums">{svc.availabilityPct}%</strong>
                </small>
                <div className="chain-strip">
                  {svc.dependencies.map((d: string) => (
                    <span className="chain-step" key={d}>{d}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Boxes size={16} /> End-to-End 6-Tier Infrastructure Topology Chain</h3>
              <p>Perimeter → Gateway → Middleware → Database → Storage/Backup → Identity</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>ASSET ID</th><th>HOST / SYSTEM</th><th>ZONE</th><th>SERVICE</th><th>IP</th><th>UPSTREAM / DOWNSTREAM</th><th>PATCH</th></tr></thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a.assetId}>
                    <td className="record-key">{a.assetId}</td>
                    <td><b>{a.name}</b><small>{a.osPlatform}</small></td>
                    <td>{a.zone}</td>
                    <td>{a.service}</td>
                    <td className="tabular-nums">{a.ip}</td>
                    <td><small>Up: {a.upstream.join(', ') || 'Edge'}</small><small>Down: {a.downstream.join(', ') || 'Leaf'}</small></td>
                    <td><span className={`status-pill ${a.patchStatus === 'CURRENT' ? 'approved' : 'pending_approval'}`}>{a.patchStatus.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'NETWORK_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Cybersecurity Operations" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Globe size={16} /> Network &amp; Firewall Policy Management (FortiGate / FortiWeb)</h3>
              <p>Perimeter, DMZ WAF, SWIFT Enclave, and Core DB segmentation rules with 24h hit telemetry</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>RULE ID</th><th>APPLIANCE</th><th>POLICY DESCRIPTION</th><th>SOURCE → DEST</th><th>PORT / TLS</th><th>24H HITS</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.firewallPolicies.map((fw) => (
                  <tr key={fw.id}>
                    <td className="record-key">{fw.id}</td>
                    <td>{fw.appliance}</td>
                    <td><b>{fw.ruleName}</b><small>Reviewed {fw.lastReviewed}</small></td>
                    <td>{fw.sourceZone} → {fw.destZone}</td>
                    <td>{fw.port}</td>
                    <td className="tabular-nums">{fw.hits24h.toLocaleString()}</td>
                    <td><span className={`status-pill ${fw.status === 'COMPLIANT' ? 'approved' : 'pending_approval'}`}>{fw.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'SERVER_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Cybersecurity Operations" insights={platform.aiInsights} onNavigate={onNavigate} />
        {statusNotice}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Server size={16} /> Server, Endpoint Security &amp; EDR/AV Fleet Control</h3>
              <p>Real-time EDR agent posture, disk encryption, USB control, and one-click VLAN isolation</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>HOSTNAME</th><th>OS PLATFORM</th><th>OWNER</th><th>AV SIGNATURES</th><th>BITLOCKER</th><th>EDR STATUS</th><th>CONTAINMENT</th></tr></thead>
              <tbody>
                {platform.endpoints.map((ep) => (
                  <tr key={ep.id}>
                    <td className="record-key">{ep.id}</td>
                    <td><b>{ep.hostname}</b></td>
                    <td>{ep.os}</td>
                    <td>{ep.owner}</td>
                    <td>{ep.avSignatures}</td>
                    <td>{ep.bitlocker ? 'AES-256 Active' : 'Disabled'}</td>
                    <td><span className={`status-pill ${ep.isolated ? 'open' : 'approved'}`}>{ep.edrStatus.replaceAll('_', ' ').toLowerCase()}</span></td>
                    <td>
                      <button
                        type="button"
                        className={`btn-inline ${ep.isolated ? 'primary' : 'danger'}`}
                        disabled={busyId === ep.id}
                        onClick={() => runAction(ep.id, () => toggleIsolateEndpoint(ep.id), `${ep.hostname} containment state updated.`)}
                      >
                        {ep.isolated ? 'Release Isolation' : 'Isolate Host'}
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

  if (viewKey === 'DATABASE_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Regulatory Compliance" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Database size={16} /> Database Security, TDE Encryption &amp; DAM Governance</h3>
              <p>Database activity monitoring, tablespace encryption, backup verification &amp; privilege review status</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>DB ID</th><th>INSTANCE</th><th>ENGINE</th><th>DAM STREAM</th><th>TDE ENCRYPTION</th><th>BACKUP VERIFIED</th><th>OPEN FINDINGS</th><th>RISK</th></tr></thead>
              <tbody>
                {platform.databaseGovernance.map((db) => (
                  <tr key={db.id}>
                    <td className="record-key">{db.id}</td>
                    <td><b>{db.instance}</b><small>Reviewed {db.lastAccessReview}</small></td>
                    <td>{db.engine}</td>
                    <td><span className={`status-pill ${db.damEnabled ? 'approved' : 'open'}`}>{db.damEnabled ? 'active' : 'missing'}</span></td>
                    <td><span className={`status-pill ${db.tdeEncrypted ? 'approved' : 'open'}`}>{db.tdeEncrypted ? 'encrypted' : 'unencrypted'}</span></td>
                    <td>{db.backupVerified ? 'SHA-256 Verified' : 'Unverified'}</td>
                    <td className="tabular-nums">{db.findingsOpen}</td>
                    <td><span className={`priority ${db.riskLevel.toLowerCase()}`}><i />{db.riskLevel}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'SOFTWARE_LICENSES') {
    const budget = platform.executiveKpis.totalBudgetUsd;
    const spend = platform.executiveKpis.totalSpendUsd;
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Executive Command" insights={platform.aiInsights} onNavigate={onNavigate} />
        <div className="insight-grid">
          <div className="insight-card static-card">
            <div className="insight-icon cyan"><Wallet size={18} /></div>
            <div className="insight-label">Annual IT Software Budget</div>
            <div className="insight-value tabular-nums">${(budget / 1000).toFixed(0)}k</div>
            <div className="insight-detail">Core infra, security &amp; DB licenses</div>
          </div>
          <div className="insight-card static-card">
            <div className="insight-icon green"><CheckCircle2 size={18} /></div>
            <div className="insight-label">Actual Committed Spend</div>
            <div className="insight-value tabular-nums">${(spend / 1000).toFixed(0)}k</div>
            <div className="insight-detail">{Math.round((spend / Math.max(1, budget)) * 100)}% budget utilization</div>
          </div>
          <div className="insight-card static-card">
            <div className="insight-icon amber"><AlertOctagon size={18} /></div>
            <div className="insight-label">EOSL / Upgrade Watch</div>
            <div className="insight-value tabular-nums">{platform.softwareLicenses.filter((l) => l.eolStatus !== 'SUPPORTED').length}</div>
            <div className="insight-detail">Middleware needing vendor/branch patch</div>
          </div>
        </div>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Boxes size={16} /> Software Licenses, Budgets &amp; End-of-Support Lifecycle</h3>
              <p>Enterprise license compliance, seat consumption, and annual renewal tracking</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>VENDOR &amp; SOFTWARE</th><th>SEATS USED</th><th>ANNUAL BUDGET</th><th>ACTUAL SPEND</th><th>RENEWAL</th><th>LIFECYCLE</th></tr></thead>
              <tbody>
                {platform.softwareLicenses.map((l) => (
                  <tr key={l.id}>
                    <td className="record-key">{l.id}</td>
                    <td><b>{l.software}</b><small>{l.vendor}</small></td>
                    <td className="tabular-nums">{l.seatsUsed} / {l.seatsTotal}</td>
                    <td className="tabular-nums">${l.annualBudgetUsd.toLocaleString()}</td>
                    <td className="tabular-nums">${l.actualSpendUsd.toLocaleString()}</td>
                    <td className="tabular-nums">{l.renewalDate}</td>
                    <td><span className={`status-pill ${l.eolStatus === 'SUPPORTED' ? 'approved' : 'pending_approval'}`}>{l.eolStatus.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'INFRA_MONITORING') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="SLA & Certificate Watch" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Cpu size={16} /> Infrastructure Health, Capacity &amp; Latency Telemetry</h3>
              <p>Live CPU, RAM, storage, p99 latency, and SLA uptime across core banking nodes</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>NODE</th><th>ROLE</th><th>CPU %</th><th>MEMORY %</th><th>STORAGE %</th><th>LATENCY</th><th>UPTIME</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.infraTelemetry.map((n) => (
                  <tr key={n.id}>
                    <td className="record-key">{n.node}</td>
                    <td>{n.role}</td>
                    <td className="tabular-nums">{n.cpuPct}%</td>
                    <td className="tabular-nums">{n.memPct}%</td>
                    <td className="tabular-nums">{n.storagePct}%</td>
                    <td className="tabular-nums">{n.latencyMs}ms</td>
                    <td className="tabular-nums"><b>{n.availabilityPct}%</b></td>
                    <td><span className={`status-pill ${n.status === 'NOMINAL' ? 'approved' : 'pending_approval'}`}>{n.status.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // ---------------- 06. VULNERABILITY & PATCH ----------------
  if (viewKey === 'PENTEST_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Vulnerability & Patch" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><ShieldAlert size={16} /> Penetration Testing &amp; Red Team Assurance</h3>
              <p>Track external CREST assessments, internal red team exercises, and retest closure</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('VULNERABILITIES')}>CVE Triage</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>ENGAGEMENT</th><th>SCOPE</th><th>TESTER</th><th>CRIT / HIGH</th><th>REMEDIATED</th><th>TARGET CLOSE</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.pentests.map((pt) => (
                  <tr key={pt.id}>
                    <td className="record-key">{pt.id}</td>
                    <td><b>{pt.scope}</b></td>
                    <td>{pt.tester}</td>
                    <td className="tabular-nums">{pt.criticalFindings} Crit / {pt.highFindings} High</td>
                    <td className="tabular-nums">{pt.remediatedCount} / {pt.totalFindings}</td>
                    <td className="tabular-nums">{pt.targetClose}</td>
                    <td><span className={`status-pill ${pt.status === 'COMPLETED' ? 'approved' : 'in_progress'}`}>{pt.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'CONFIG_COMPLIANCE') {
    const certs = enterpriseData?.certificates || [];
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Regulatory Compliance" insights={platform.aiInsights} onNavigate={onNavigate} />
        {statusNotice}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><HardDrive size={16} /> Secure Configuration Baselines (CIS Benchmarks)</h3>
              <p>Detect configuration drift and remediate hardened OS, Database &amp; Firewall baselines</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>BASELINE ID</th><th>HARDENING STANDARD</th><th>SYSTEMS</th><th>COMPLIANCE</th><th>DRIFTED</th><th>STATUS</th><th>ACTION</th></tr></thead>
              <tbody>
                {platform.configBaselines.map((b) => (
                  <tr key={b.id}>
                    <td className="record-key">{b.id}</td>
                    <td><b>{b.standard}</b></td>
                    <td className="tabular-nums">{b.systemsCount}</td>
                    <td className="tabular-nums"><b>{b.compliancePct}%</b></td>
                    <td className="tabular-nums">{b.driftedAssets}</td>
                    <td><span className={`status-pill ${b.status === 'COMPLIANT' ? 'approved' : 'pending_approval'}`}>{b.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                    <td>
                      {b.driftedAssets > 0 && (
                        <button
                          type="button"
                          className="btn-inline primary"
                          disabled={busyId === b.id}
                          onClick={() => runAction(b.id, () => remediateConfigBaseline(b.id), `Remediated drift on ${b.standard}.`)}
                        >
                          Remediate Drift
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><KeyRound size={16} /> Certificate &amp; Encryption Watch (PKI / TLS)</h3>
              <p>HSM, SWIFT, and API Gateway certificate expiration monitoring</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>CERT ID</th><th>COMMON NAME</th><th>ISSUER</th><th>ASSET</th><th>EXPIRES IN</th><th>STATUS</th></tr></thead>
              <tbody>
                {certs.map((c) => (
                  <tr key={c.id}>
                    <td className="record-key">{c.id}</td>
                    <td><b>{c.commonName}</b></td>
                    <td>{c.issuer}</td>
                    <td>{c.asset}</td>
                    <td className="tabular-nums">{c.expiresInDays}d</td>
                    <td><span className={`status-pill ${c.expiresInDays <= 21 ? 'open' : 'approved'}`}>{c.status.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'REMEDIATION_TRACKING') {
    const vulns = enterpriseData?.vulnerabilities || [];
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Vulnerability & Patch" insights={platform.aiInsights} onNavigate={onNavigate} />
        {statusNotice}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Activity size={16} /> Workflow 1: Vulnerability → Patch → CAB Change → Verified Closure</h3>
              <p>End-to-end cross-module remediation chain linking CVEs, tickets, patches, RFCs, and risk closure</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('VULNERABILITIES')}>Full CVE Board</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>CVE / ID</th><th>ASSET / SERVICE</th><th>LINKED TICKET</th><th>PATCH</th><th>CAB CHANGE</th><th>RISK REF</th><th>STAGE</th><th>ADVANCE</th></tr></thead>
              <tbody>
                {vulns.map((v) => (
                  <tr key={v.id}>
                    <td><b className="record-key">{v.cve}</b><small>{v.title}</small></td>
                    <td>{v.asset}<small>{v.service}</small></td>
                    <td className="record-key">{v.linkedTicket}</td>
                    <td className="record-key">{v.linkedPatch}</td>
                    <td className="record-key">{v.linkedChange}</td>
                    <td className="record-key">{v.linkedRisk}</td>
                    <td><span className={`status-pill ${v.status === 'VERIFIED_CLOSED' ? 'approved' : 'in_progress'}`}>{v.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                    <td>
                      {v.status !== 'VERIFIED_CLOSED' && (
                        <button
                          type="button"
                          className="btn-inline primary"
                          disabled={busyId === v.id}
                          onClick={() => runAction(v.id, () => remediateVulnerability(v.id), `Advanced remediation stage for ${v.cve}.`)}
                        >
                          Advance Chain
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

  if (viewKey === 'EXPOSURE_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Vulnerability & Patch" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Globe size={16} /> External Attack Surface, Web App &amp; Email Security (DMARC)</h3>
              <p>Continuous perimeter posture across mobile APIs, email anti-spoofing, and partner endpoints</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>SURFACE ID</th><th>EXPOSED ENDPOINT</th><th>PROTECTION / PROTOCOL</th><th>DMARC / DKIM</th><th>RATING</th><th>OPEN ISSUES</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.exposureSurface.map((ex) => (
                  <tr key={ex.id}>
                    <td className="record-key">{ex.id}</td>
                    <td><b>{ex.surface}</b></td>
                    <td>{ex.vector}</td>
                    <td>{ex.dmarcDkim}</td>
                    <td><b>{ex.rating}</b></td>
                    <td className="tabular-nums">{ex.openIssues}</td>
                    <td><span className={`status-pill ${ex.status === 'PROTECTED' ? 'approved' : 'pending_approval'}`}>{ex.status.toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // ---------------- 07. IDENTITY & ACCESS ----------------
  if (viewKey === 'ACCESS_GOVERNANCE') {
    const roles = enterpriseData?.rbacRoles || [];
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Identity & SoD" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Users size={16} /> Built-in RBAC Governance &amp; Least-Privilege Entitlements</h3>
              <p>All entitlements are enforced server-side via scrypt password hashing + TOTP MFA without external Keycloak/LDAP</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('IDENTITY')}>Manage Users &amp; MFA</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>ROLE NAME</th><th>PERMISSION SCOPE</th><th>SOD CONSTRAINT</th><th>MFA ENFORCED</th><th>ACTIVE USERS</th></tr></thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.role}>
                    <td><b>{r.role}</b></td>
                    <td>{r.scope}</td>
                    <td>{r.sodConstraint}</td>
                    <td><span className="status-pill approved">{r.mfaRequired ? 'Required' : 'Optional'}</span></td>
                    <td className="tabular-nums">{r.activeUsers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'PRIVILEGED_ACCESS') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Identity & SoD" insights={platform.aiInsights} onNavigate={onNavigate} />
        {statusNotice}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><KeyRound size={16} /> Privileged Access Management (PAM Vault &amp; Password Rotation)</h3>
              <p>Dual-custody checkout, session recording, and automated credential rotation for Tier-0 DB/HSM/FW accounts</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>PAM ID</th><th>ACCOUNT</th><th>TARGET SYSTEM</th><th>ROTATION CADENCE</th><th>LAST ROTATED</th><th>DUAL CUSTODY</th><th>STATUS</th><th>ACTION</th></tr></thead>
              <tbody>
                {platform.pamAccounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="record-key">{acc.id}</td>
                    <td><b>{acc.accountName}</b></td>
                    <td>{acc.system}</td>
                    <td className="tabular-nums">Every {acc.rotationDays}d</td>
                    <td>{acc.lastRotated}</td>
                    <td>{acc.dualCustody ? 'Enforced' : 'Pending Upgrade'}</td>
                    <td><span className={`status-pill ${acc.status === 'VAULTED' ? 'approved' : 'pending_approval'}`}>{acc.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                    <td>
                      <button
                        type="button"
                        className="btn-inline primary"
                        disabled={busyId === acc.id}
                        onClick={() => runAction(acc.id, () => rotatePamAccount(acc.id), `Rotated credential & enforced dual-custody for ${acc.accountName}.`)}
                      >
                        <RefreshCw size={13} /> Rotate Now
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

  if (viewKey === 'MFA_MGMT') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Identity & SoD" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><LockKeyhole size={16} /> TOTP Multi-Factor Authentication Governance</h3>
              <p>Google Authenticator / RFC 6238 TOTP enforcement policy and active session assurance</p>
            </div>
            <button type="button" className="btn-inline primary" onClick={() => onNavigate('IDENTITY')}>
              Enroll / Manage My TOTP
            </button>
          </div>
          <div className="bento-3-grid" style={{ padding: 16 }}>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">CURRENT SESSION IDENTITY</small>
              <b style={{ display: 'block', marginTop: 4, fontSize: 16, color: '#f8fafc' }}>{authUser.displayName}</b>
              <small className="cat-meta-text">{authUser.email} · {authUser.role}</small>
            </div>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">TOTP VERIFICATION STATE</small>
              <b style={{ display: 'block', marginTop: 4, fontSize: 16, color: authUser.mfaVerified ? '#34d399' : '#fbbf24' }}>
                {authUser.mfaVerified ? 'Verified (Full Sensitive Route Access)' : 'Pending Verification'}
              </b>
              <small className="cat-meta-text">MfaAuthorizationFilter active on mutations</small>
            </div>
            <div className="panel" style={{ padding: 14, background: '#0b121e' }}>
              <small className="cat-meta-text">BANK-WIDE MFA MANDATE</small>
              <b style={{ display: 'block', marginTop: 4, fontSize: 16, color: '#38bdf8' }}>
                {platform.systemSettings.enforceMfaAllRoles ? 'Mandatory for All Roles' : 'Privileged Roles Only'}
              </b>
              <small className="cat-meta-text">Built-in RFC 6238 TOTP</small>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (viewKey === 'SOD_MATRIX') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Identity & SoD" insights={platform.aiInsights} onNavigate={onNavigate} />
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><Shield size={16} /> Segregation of Duties (SoD) Policy Matrix</h3>
              <p>Server-enforced Maker-Checker and role separation rules preventing self-approval conflicts</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>RULE ID</th><th>CONFLICTING ROLE / ACTION PAIR</th><th>BANKING CONTROL POLICY</th><th>ENFORCEMENT</th></tr></thead>
              <tbody>
                {platform.sodConflicts.map((s) => (
                  <tr key={s.id}>
                    <td className="record-key">{s.id}</td>
                    <td><b>{s.conflictPair}</b></td>
                    <td>{s.rule}</td>
                    <td><span className="status-pill approved">{s.enforcement.replaceAll('_', ' ')}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // ACCESS_CERTIFICATION default
  return (
    <div className="cat-stack">
      <AiIntelligenceBanner domain="Identity & SoD" insights={platform.aiInsights} onNavigate={onNavigate} />
      {statusNotice}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3><CheckCircle2 size={16} /> Periodic User Access Certification Campaigns</h3>
            <p>Quarterly manager &amp; application owner attestation for Core Banking, SWIFT, and BITSCOM roles</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>CAMPAIGN</th><th>ACCOUNTS</th><th>REVIEWED</th><th>REVOKED</th><th>DUE DATE</th><th>STATUS</th><th>ACTION</th></tr></thead>
            <tbody>
              {platform.accessCertifications.map((c) => (
                <tr key={c.id}>
                  <td><b className="record-key">{c.id}</b><small>{c.campaign}</small></td>
                  <td className="tabular-nums">{c.totalAccounts}</td>
                  <td className="tabular-nums">{c.reviewed} / {c.totalAccounts}</td>
                  <td className="tabular-nums">{c.revoked}</td>
                  <td className="tabular-nums">{c.dueDate}</td>
                  <td><span className={`status-pill ${c.status === 'COMPLETED' ? 'approved' : 'pending_approval'}`}>{c.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  <td>
                    {c.status !== 'COMPLETED' && (
                      <button
                        type="button"
                        className="btn-inline primary"
                        disabled={busyId === c.id}
                        onClick={() => runAction(c.id, () => certifyAccessCampaign(c.id), `Completed attestation for ${c.campaign}.`)}
                      >
                        Complete Attestation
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
