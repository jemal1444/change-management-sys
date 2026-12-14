import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  BriefcaseBusiness,
  CheckCircle2,
  Download,
  FileCheck2,
  Plus,
  Settings,
  Users,
} from 'lucide-react';
import {
  AuthUser,
  createRbacUser,
  listRbacUsers,
  toggleRbacUser,
} from '../auth';
import { EnterpriseOverviewData } from '../enterpriseApi';
import {
  completeVendorReview,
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
  authUser,
  onReload,
  onNavigate,
}: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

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
    if (viewKey === 'USER_MGMT') {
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

  // ---------------- 08. VENDOR & THIRD PARTIES ----------------
  if (viewKey === 'VENDOR_REGISTER') {
    return (
      <div className="cat-stack">
        <AiIntelligenceBanner domain="Enterprise Risk" insights={platform.aiInsights} onNavigate={onNavigate} />
        {notices}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><BriefcaseBusiness size={16} /> Third-Party Vendor Register &amp; External Connectivity</h3>
              <p>Vendor security due diligence, SLA compliance, renewal tracking, and external mTLS links</p>
            </div>
            <button type="button" className="btn-inline" onClick={() => onNavigate('THIRD_PARTY_RISK')}>
              Open Risk Scoring
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>VENDOR</th><th>CATEGORY</th><th>RISK</th><th>DUE DILIGENCE</th><th>SLA TARGET / ACTUAL</th><th>RENEWAL</th><th>CONNECTIVITY</th><th>ACTION</th></tr></thead>
              <tbody>
                {platform.vendors.map((v) => (
                  <tr key={v.id}>
                    <td><b className="record-key">{v.name}</b><small>{v.id}</small></td>
                    <td>{v.category}</td>
                    <td><RiskLevelBadge level={v.riskRating} /></td>
                    <td>{v.dueDiligence}</td>
                    <td className="tabular-nums">{v.slaTargetPct}% / <b>{v.actualSlaPct}%</b></td>
                    <td className="tabular-nums">{v.renewalDate}</td>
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

  if (viewKey === 'THIRD_PARTY_RISK') {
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
      </div>
    );
  }

  // ---------------- 09. PLATFORM ADMINISTRATION ----------------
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
            <button type="button" className="btn-inline" onClick={() => onNavigate('ENTERPRISE_SUITE')}>Enterprise Suite</button>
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
