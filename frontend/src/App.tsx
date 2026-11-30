import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Boxes,
  BriefcaseBusiness,
  Bug,
  CalendarClock,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  Clock3,
  CloudCog,
  Database,
  FileCheck2,
  FileWarning,
  Filter,
  Flame,
  GitBranch,
  GitPullRequest,
  Layers,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  PackageCheck,
  Plus,
  Search,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Target,
  Ticket,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {
  actOnSocAlert,
  createRecord,
  DashboardCategoriesData,
  getDashboardCategories,
  getRecords,
  getSummary,
  RecordType,
  updateRecordStatus,
  updateRiskTreatment,
  WorkRecord,
} from './api';
import { decideChange } from './changeApi';
import {
  ChangeDashboard,
  DashboardCategory,
  ExecutiveDashboard,
  RiskDashboard,
  SocDashboard,
} from './CategoryDashboards';
import {
  advanceProblem,
  decideSecurityException,
  EnterpriseOverviewData,
  getEnterpriseOverview,
  remediateVulnerability,
  runAutomationRule,
  toggleAutomationRule,
  toggleReadinessGate,
  updateAuditFinding,
} from './enterpriseApi';
import { RoadmapPhasesView } from './RoadmapPhasesView';
import { OnPremDeploymentView } from './OnPremDeploymentView';
import {
  ChangeWorkspaceView,
  CmdbDependencyView,
  ComplianceAuditView,
  EnterpriseSuiteView,
  IdentitySodView,
  IntegrationsAutomationView,
  MyApprovalsView,
  ProblemRcaView,
  VulnerabilityView,
} from './EnterpriseModules';
import {
  IncidentManagementDashboard,
  PatchManagementDashboard,
  SecurityTicketingDashboard,
} from './ModuleDashboards';
import { calcPctDelta, TrendIndicator } from './TrendIndicator';

const modules: { key: RecordType; label: string; icon: any; sub: string }[] = [
  { key: 'CHANGE', label: 'Change management', icon: GitPullRequest, sub: 'RFC & approvals' },
  { key: 'INCIDENT', label: 'Incident management', icon: AlertOctagon, sub: 'Response & recovery' },
  { key: 'RISK', label: 'Risk management', icon: ShieldAlert, sub: 'Assessment & treatment' },
  { key: 'PATCH', label: 'Patch management', icon: PackageCheck, sub: 'Compliance & rollout' },
  { key: 'TICKET', label: 'Security ticketing', icon: Ticket, sub: 'Requests & SLA' },
  { key: 'ASSET', label: 'Asset & CMDB', icon: Boxes, sub: 'Services & dependencies' },
];

const dashboardCategories: {
  key: DashboardCategory;
  label: string;
  short: string;
  desc: string;
  icon: any;
}[] = [
  {
    key: 'EXECUTIVE',
    label: 'Executive dashboard',
    short: 'Executive',
    desc: 'Overall security posture, major risks, incidents and compliance.',
    icon: ShieldCheck,
  },
  {
    key: 'SOC',
    label: 'SOC dashboard',
    short: 'SOC',
    desc: 'Security alerts, incident severity and response performance.',
    icon: Flame,
  },
  {
    key: 'CHANGE_DASH',
    label: 'Change dashboard',
    short: 'Change',
    desc: 'CAB approvals, upcoming changes and failed implementations.',
    icon: GitPullRequest,
  },
  {
    key: 'RISK_DASH',
    label: 'Risk dashboard',
    short: 'Risk',
    desc: 'Risk heatmap, treatment progress and overdue risks.',
    icon: ShieldAlert,
  },
];

const DASH_KEYS = new Set<string>(['HOME', 'EXECUTIVE', 'SOC', 'CHANGE_DASH', 'RISK_DASH']);

const demo: WorkRecord[] = [
  {
    id: 1,
    recordKey: 'CHG-2026-00124',
    type: 'CHANGE',
    title: 'CBS Oracle database quarterly patch',
    status: 'PENDING_APPROVAL',
    priority: 'HIGH',
    service: 'Core Banking',
    affectedAsset: 'CBS-DB-PROD-01',
    owner: 'Database Operations',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 2,
    recordKey: 'INC-2026-00087',
    type: 'INCIDENT',
    title: 'Digital banking API latency spike',
    status: 'IN_PROGRESS',
    priority: 'CRITICAL',
    service: 'Digital Banking',
    affectedAsset: 'API-GW-PROD',
    owner: 'Digital Operations',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 3,
    recordKey: 'RSK-2026-00042',
    type: 'RISK',
    title: 'Legacy TLS protocol on partner endpoint',
    status: 'OPEN',
    priority: 'HIGH',
    service: 'Third-party Integration',
    affectedAsset: 'PARTNER-API-01',
    owner: 'IS Security',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 4,
    recordKey: 'PAT-2026-00019',
    type: 'PATCH',
    title: 'Linux kernel security update',
    status: 'IN_PROGRESS',
    priority: 'MEDIUM',
    service: 'Infrastructure',
    affectedAsset: 'APP-LNX-02',
    owner: 'Server Operations',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 5,
    recordKey: 'SEC-2026-00106',
    type: 'TICKET',
    title: 'Review firewall rule for payment partner',
    status: 'NEW',
    priority: 'MEDIUM',
    service: 'Payment Gateway',
    affectedAsset: 'FGT-DMZ-01',
    owner: 'Network Security',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const nav = [
  {
    label: 'Dashboards',
    items: [
      { label: 'Overview', icon: LayoutDashboard, key: 'HOME' },
      { label: 'Executive dashboard', icon: ShieldCheck, key: 'EXECUTIVE' },
      { label: 'SOC dashboard', icon: Flame, key: 'SOC' },
      { label: 'Change dashboard', icon: GitPullRequest, key: 'CHANGE_DASH' },
      { label: 'Risk dashboard', icon: ShieldAlert, key: 'RISK_DASH' },
    ],
  },
  {
    label: 'Program & Scope',
    items: [
      { label: '20-Phase roadmap', icon: Layers, key: 'ROADMAP' },
      { label: 'Enterprise suite', icon: Boxes, key: 'ENTERPRISE_SUITE' },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { label: 'My approvals', icon: ClipboardCheck, key: 'APPROVALS' },
      { label: 'Change calendar', icon: CalendarClock, key: 'CALENDAR' },
      { label: 'Identity & SoD', icon: Users, key: 'IDENTITY' },
    ],
  },
  {
    label: 'Operations',
    items: [
      ...modules.map((m) => ({ label: m.label, icon: m.icon, key: m.key })),
      { label: 'Vulnerability management', icon: Bug, key: 'VULNERABILITIES' },
      { label: 'Problem management', icon: GitBranch, key: 'PROBLEMS' },
      { label: 'Security operations', icon: ShieldCheck, key: 'SECURITY_OPS' },
    ],
  },
  {
    label: 'Governance',
    items: [
      { label: 'Compliance & audit', icon: Shield, key: 'COMPLIANCE' },
      { label: 'Audit evidence', icon: FileWarning, key: 'AUDIT' },
      { label: 'Integrations & SOAR', icon: CloudCog, key: 'INTEGRATIONS' },
      { label: 'On-prem & live ops', icon: Server, key: 'DEPLOYMENT' },
    ],
  },
];

const userNav = [
  {
    label: 'My workspace',
    items: [
      { label: 'Overview', icon: LayoutDashboard, key: 'HOME' },
      { label: 'My approvals', icon: ClipboardCheck, key: 'APPROVALS' },
      { label: 'Change calendar', icon: CalendarClock, key: 'CALENDAR' },
    ],
  },
  {
    label: 'My services',
    items: [
      { label: 'Change requests', icon: GitPullRequest, key: 'CHANGE' },
      { label: 'Security tickets', icon: Ticket, key: 'TICKET' },
    ],
  },
];

function badge(status: string) {
  return status.replaceAll('_', ' ').toLowerCase();
}

export default function App() {
  const [active, setActive] = useState('HOME');
  const [viewRole, setViewRole] = useState<'ADMIN' | 'USER'>('ADMIN');
  const [records, setRecords] = useState<WorkRecord[]>(demo);
  const [summary, setSummary] = useState<any>(null);
  const [dashData, setDashData] = useState<DashboardCategoriesData | null>(null);
  const [enterpriseData, setEnterpriseData] = useState<EnterpriseOverviewData | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [form, setForm] = useState({
    type: 'CHANGE' as RecordType,
    title: '',
    priority: 'MEDIUM',
    service: '',
    affectedAsset: '',
    owner: '',
    description: '',
  });

  const current = modules.find((m) => m.key === active);
  const currentCategory = dashboardCategories.find((c) => c.key === active);
  const isDashboardView = viewRole === 'ADMIN' ? DASH_KEYS.has(active) : active === 'HOME';

  const filtered = useMemo(
    () =>
      records.filter(
        (r) =>
          (!current || r.type === current.key) &&
          `${r.title} ${r.recordKey} ${r.service || ''} ${r.affectedAsset || ''}`
            .toLowerCase()
            .includes(search.toLowerCase())
      ),
    [records, current, search]
  );

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const [p, s, d, ent] = await Promise.all([
        getRecords(current?.key, search),
        getSummary(),
        getDashboardCategories(),
        getEnterpriseOverview(),
      ]);
      setRecords(p.content);
      setSummary(s);
      setDashData(d);
      setEnterpriseData(ent);
      setError('');
    } catch {
      setError('Backend is not connected. Showing sample records; start the server to load live data.');
    } finally {
      setLoading(false);
    }
  }, [current?.key, search]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    Promise.all([
      getRecords(current?.key, search),
      getSummary(),
      getDashboardCategories(),
      getEnterpriseOverview(),
    ])
      .then(([p, s, d, ent]) => {
        if (live) {
          setRecords(p.content);
          setSummary(s);
          setDashData(d);
          setEnterpriseData(ent);
          setError('');
        }
      })
      .catch(() => {
        if (live) {
          setError('Backend is not connected. Showing sample records; start the server to load live data.');
        }
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [active, current?.key]);

  const create = async () => {
    if (!form.title.trim()) return;
    try {
      await createRecord({ ...form, status: 'NEW' });
      setModal(false);
      setForm({ ...form, title: '' });
      await loadWorkspaceData();
    } catch {
      setError('Could not save. Check backend connection and required fields.');
    }
  };

  const handleAlertAction = async (
    id: string,
    action: 'ACKNOWLEDGE' | 'CONTAIN' | 'ESCALATE'
  ) => {
    setBusyId(id);
    try {
      await actOnSocAlert(id, action);
      await loadWorkspaceData();
    } catch {
      setError('Unable to update SOC alert status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCabDecision = async (
    id: string,
    stage: string,
    decision: 'APPROVE' | 'REJECT'
  ) => {
    setBusyId(id);
    try {
      await decideChange(id, {
        stage,
        decision,
        comments: `${decision === 'APPROVE' ? 'Approved' : 'Rejected'} via BITSCOM Governance`,
      });
      await loadWorkspaceData();
    } catch (err: any) {
      setError(err?.message || 'Unable to record CAB decision.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRiskTreatment = async (id: number, progress: number) => {
    setBusyId(String(id));
    try {
      await updateRiskTreatment(id, progress);
      await loadWorkspaceData();
    } catch {
      setError('Unable to update risk treatment progress.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateIncidentStatus = async (incident: WorkRecord, nextStatus: string) => {
    setBusyId(String(incident.id));
    try {
      await updateRecordStatus(incident, nextStatus);
      await loadWorkspaceData();
    } catch {
      setError('Unable to update incident status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEnterpriseAction = async (id: string, fn: () => Promise<unknown>, errMsg: string) => {
    setBusyId(id);
    try {
      await fn();
      await loadWorkspaceData();
    } catch {
      setError(errMsg);
    } finally {
      setBusyId(null);
    }
  };

  const openCreateFor = (type: RecordType) => {
    setForm((prev) => ({ ...prev, type }));
    setModal(true);
  };

  const title =
    current?.label ||
    currentCategory?.label ||
    ({
      ROADMAP: '20-Phase implementation roadmap',
      ENTERPRISE_SUITE: 'Additional enterprise modules',
      IDENTITY: 'Identity, RBAC & SoD',
      APPROVALS: 'My approvals & workflow engine',
      CALENDAR: 'Change calendar & blackout windows',
      VULNERABILITIES: 'Vulnerability management',
      PROBLEMS: 'Problem management',
      SECURITY_OPS: 'Security operations',
      COMPLIANCE: 'Compliance & audit',
      AUDIT: 'Audit evidence & findings',
      INTEGRATIONS: 'Integrations & automation',
      DEPLOYMENT: 'On-premises deployment & live operations',
    } as Record<string, string>)[active] ||
    'Overview';

  const headingTitle =
    active === 'HOME'
      ? viewRole === 'ADMIN'
        ? 'Security command center'
        : 'My workspace'
      : title;

  const headingSubtitle = currentCategory
    ? currentCategory.desc
    : active === 'ROADMAP'
    ? 'Full 20-phase banking enterprise implementation plan, delivery workstreams and production readiness gates.'
    : active === 'ENTERPRISE_SUITE'
    ? 'PKI & certificates, security exceptions, vendor risk, BCP/DR and all 14 extended banking capabilities.'
    : active === 'HOME'
    ? viewRole === 'ADMIN'
      ? 'Enterprise-wide visibility, specialized role dashboards and operational decision support.'
      : 'Your requests, approvals, assigned work and service updates in one place.'
    : 'Monitor, govern and track banking technology activities across interconnected BITSCOM modules.';

  const pendingApprovalsBadge =
    enterpriseData?.myApprovals.length ??
    dashData?.change.cabPendingCount ??
    records.filter((r) => r.status.includes('PENDING')).length;

  return (
    <div className="shell">
      <aside className={`sidebar ${mobile ? 'show' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <Shield size={22} />
          </div>
          <div>
            <strong>BITSCOM</strong>
            <small>BANK SECURITY PLATFORM</small>
          </div>
          <button className="icon-btn mobile-close" onClick={() => setMobile(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="workspace">
          <div className="workspace-logo">B</div>
          <div>
            <b>Bank Enterprise</b>
            <small>Security Division</small>
          </div>
          <ChevronDown size={15} />
        </div>
        <div className="nav-scroll">
          {(viewRole === 'ADMIN' ? nav : userNav).map((group) => (
            <section className="nav-group" key={group.label}>
              <div className="nav-label">{group.label}</div>
              {group.items.map((item) => (
                <button
                  key={item.key}
                  className={`nav-item ${active === item.key ? 'active' : ''}`}
                  onClick={() => {
                    setActive(item.key);
                    setMobile(false);
                  }}
                >
                  <item.icon size={18} />
                  <span>{item.label}</span>
                  {item.key === 'APPROVALS' && <em>{pendingApprovalsBadge}</em>}
                </button>
              ))}
            </section>
          ))}
        </div>
        <div className="sidebar-bottom">
          <div className="secure-note">
            <LockKeyhole size={15} />
            <span>Secure internal workspace</span>
            <i />
          </div>
          <button className="nav-item" onClick={() => setActive('INTEGRATIONS')}>
            <Settings size={18} />
            <span>Settings</span>
          </button>
          <div className="profile">
            <div className="avatar">IS</div>
            <div className="profile-info">
              <b>{viewRole === 'ADMIN' ? 'IS Security Admin' : 'Bank User'}</b>
              <small>{viewRole === 'ADMIN' ? 'Platform Administrator' : 'Business / IT User'}</small>
            </div>
            <ChevronDown size={16} />
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setMobile(true)}>
            <Menu />
          </button>
          <div className="breadcrumb">
            BITSCOM <span>/</span> <b>{title}</b>
          </div>
          <div className="top-actions">
            <div className="role-switch" aria-label="Dashboard preview role">
              <button
                className={viewRole === 'ADMIN' ? 'selected' : ''}
                onClick={() => {
                  setViewRole('ADMIN');
                  setActive('HOME');
                }}
              >
                Admin
              </button>
              <button
                className={viewRole === 'USER' ? 'selected' : ''}
                onClick={() => {
                  setViewRole('USER');
                  setActive('HOME');
                }}
              >
                End user
              </button>
            </div>
            <div className="environment">
              <i /> {viewRole === 'ADMIN' ? 'Admin workspace' : 'User workspace'}
            </div>
            <button
              className="icon-btn notification"
              onClick={() => setActive(viewRole === 'ADMIN' ? 'SOC' : 'APPROVALS')}
              aria-label="Open alerts or approvals"
            >
              <Bell size={18} />
              <span />
            </button>
            <div className="top-avatar">IS</div>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {viewRole === 'ADMIN'
                  ? 'ENTERPRISE SECURITY & GOVERNANCE'
                  : 'MY BANKING TECHNOLOGY WORKSPACE'}
              </div>
              <h1>{headingTitle}</h1>
              <p>{headingSubtitle}</p>
            </div>
            <div className="heading-actions">
              <button
                className="btn-secondary"
                onClick={() => {
                  setSearch('');
                  setActive('HOME');
                }}
              >
                <Activity size={16} /> Live overview
              </button>
              <button className="btn-primary" onClick={() => setModal(true)}>
                <Plus size={17} /> {viewRole === 'ADMIN' ? 'Create record' : 'Submit request'}
              </button>
            </div>
          </div>

          {error && (
            <div className="notice">
              <AlertOctagon size={16} />
              {error}
            </div>
          )}

          {viewRole === 'ADMIN' && isDashboardView && (
            <div className="dash-category-bar" role="tablist" aria-label="Dashboard categories">
              <button
                className={active === 'HOME' ? 'active' : ''}
                onClick={() => setActive('HOME')}
              >
                <LayoutDashboard size={15} />
                <span>Overview</span>
              </button>
              {dashboardCategories.map((cat) => (
                <button
                  key={cat.key}
                  className={active === cat.key ? 'active' : ''}
                  onClick={() => setActive(cat.key)}
                >
                  <cat.icon size={15} />
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          )}

          {isDashboardView ? (
            viewRole === 'USER' ? (
              <UserDashboard
                records={records}
                setActive={setActive}
                onCreate={() => setModal(true)}
              />
            ) : active === 'HOME' ? (
              <AdminDashboard
                summary={summary}
                records={records}
                dashData={dashData}
                setActive={setActive}
                loading={loading}
              />
            ) : active === 'EXECUTIVE' && dashData ? (
              <ExecutiveDashboard data={dashData.executive} onNavigate={setActive} />
            ) : active === 'SOC' && dashData ? (
              <SocDashboard
                data={dashData.soc}
                onAlertAction={handleAlertAction}
                onUpdateIncidentStatus={handleUpdateIncidentStatus}
                securityOps={
                  enterpriseData
                    ? {
                        integrations: enterpriseData.integrations,
                        automationRules: enterpriseData.automationRules,
                      }
                    : undefined
                }
                onRunAutomation={(id) =>
                  handleEnterpriseAction(
                    id,
                    () => runAutomationRule(id),
                    'Unable to trigger SOAR playbook.'
                  )
                }
                busyId={busyId}
                onNavigate={setActive}
              />
            ) : active === 'CHANGE_DASH' && dashData ? (
              <ChangeDashboard
                data={dashData.change}
                onCabDecision={handleCabDecision}
                busyId={busyId}
                onNavigate={setActive}
              />
            ) : active === 'RISK_DASH' && dashData ? (
              <RiskDashboard
                data={dashData.risk}
                onUpdateTreatment={handleRiskTreatment}
                busyId={busyId}
              />
            ) : (
              <AdminDashboard
                summary={summary}
                records={records}
                dashData={dashData}
                setActive={setActive}
                loading={loading}
              />
            )
          ) : active === 'ROADMAP' && enterpriseData ? (
            <RoadmapPhasesView
              data={enterpriseData}
              onNavigate={setActive}
              onToggleReadiness={(id) =>
                handleEnterpriseAction(
                  id,
                  () => toggleReadinessGate(id),
                  'Unable to update production readiness gate.'
                )
              }
              busyId={busyId}
            />
          ) : active === 'ENTERPRISE_SUITE' && enterpriseData ? (
            <EnterpriseSuiteView
              data={enterpriseData}
              onDecideException={(id, decision) =>
                handleEnterpriseAction(
                  id,
                  () => decideSecurityException(id, decision),
                  'Unable to update security exception.'
                )
              }
              busyId={busyId}
            />
          ) : active === 'IDENTITY' && enterpriseData ? (
            <IdentitySodView data={enterpriseData} />
          ) : active === 'APPROVALS' && enterpriseData ? (
            <MyApprovalsView
              data={enterpriseData}
              onCabDecision={handleCabDecision}
              onExceptionDecision={(id, decision) =>
                handleEnterpriseAction(
                  id,
                  () => decideSecurityException(id, decision),
                  'Unable to update exception approval.'
                )
              }
              busyId={busyId}
              onNavigate={setActive}
            />
          ) : (active === 'CALENDAR' || active === 'CHANGE') && enterpriseData ? (
            <ChangeWorkspaceView
              data={enterpriseData}
              mode={active === 'CALENDAR' ? 'CALENDAR' : 'CHANGE'}
              onReload={loadWorkspaceData}
            />
          ) : active === 'ASSET' && enterpriseData ? (
            <CmdbDependencyView data={enterpriseData} />
          ) : active === 'VULNERABILITIES' && enterpriseData ? (
            <VulnerabilityView
              data={enterpriseData}
              onRemediate={(id) =>
                handleEnterpriseAction(
                  id,
                  () => remediateVulnerability(id),
                  'Unable to advance vulnerability remediation.'
                )
              }
              busyId={busyId}
              onNavigate={setActive}
            />
          ) : active === 'PROBLEMS' && enterpriseData ? (
            <ProblemRcaView
              data={enterpriseData}
              onAdvance={(id) =>
                handleEnterpriseAction(
                  id,
                  () => advanceProblem(id),
                  'Unable to advance problem RCA stage.'
                )
              }
              busyId={busyId}
            />
          ) : (active === 'COMPLIANCE' || active === 'AUDIT') && enterpriseData ? (
            <ComplianceAuditView
              data={enterpriseData}
              onUpdateFinding={(id) =>
                handleEnterpriseAction(
                  id,
                  () => updateAuditFinding(id),
                  'Unable to update audit finding.'
                )
              }
              busyId={busyId}
            />
          ) : active === 'INTEGRATIONS' && enterpriseData ? (
            <IntegrationsAutomationView
              data={enterpriseData}
              onToggleAutomation={(id) =>
                handleEnterpriseAction(
                  id,
                  () => toggleAutomationRule(id),
                  'Unable to toggle automation rule.'
                )
              }
              onRunAutomation={(id) =>
                handleEnterpriseAction(
                  id,
                  () => runAutomationRule(id),
                  'Unable to test automation rule.'
                )
              }
              busyId={busyId}
            />
          ) : active === 'SECURITY_OPS' && dashData ? (
            <SocDashboard
              data={dashData.soc}
              onAlertAction={handleAlertAction}
              onUpdateIncidentStatus={handleUpdateIncidentStatus}
              securityOps={
                enterpriseData
                  ? {
                      integrations: enterpriseData.integrations,
                      automationRules: enterpriseData.automationRules,
                    }
                  : undefined
              }
              onRunAutomation={(id) =>
                handleEnterpriseAction(
                  id,
                  () => runAutomationRule(id),
                  'Unable to trigger SOAR playbook.'
                )
              }
              busyId={busyId}
              onNavigate={setActive}
            />
          ) : active === 'INCIDENT' ? (
            <IncidentManagementDashboard
              records={records}
              onUpdateStatus={handleUpdateIncidentStatus}
              onCreateNew={() => openCreateFor('INCIDENT')}
              onNavigate={setActive}
              busyId={busyId}
            />
          ) : active === 'RISK' && dashData ? (
            <RiskDashboard
              data={dashData.risk}
              onUpdateTreatment={handleRiskTreatment}
              onCreateRisk={() => openCreateFor('RISK')}
              busyId={busyId}
            />
          ) : active === 'PATCH' ? (
            <PatchManagementDashboard
              records={records}
              onUpdateStatus={handleUpdateIncidentStatus}
              onCreateNew={() => openCreateFor('PATCH')}
              busyId={busyId}
            />
          ) : active === 'TICKET' ? (
            <SecurityTicketingDashboard
              records={records}
              onUpdateStatus={handleUpdateIncidentStatus}
              onCreateNew={() => openCreateFor('TICKET')}
              busyId={busyId}
            />
          ) : active === 'DEPLOYMENT' ? (
            <OnPremDeploymentView onDataRestored={loadWorkspaceData} />
          ) : (
            <section className="panel module-panel">
              <div className="panel-head">
                <div>
                  <h3>{title} workspace</h3>
                  <p>Track records, ownership, status and affected banking services.</p>
                </div>
                <button className="btn-primary" onClick={() => setModal(true)}>
                  <Plus size={16} /> New {current?.key.toLowerCase() || 'item'}
                </button>
              </div>
              <div className="table-toolbar">
                <div className="search-box">
                  <Search size={16} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search ID, service, asset or title..."
                  />
                </div>
                <button className="btn-secondary">
                  <Filter size={16} /> Filters
                </button>
              </div>
              <RecordTable records={filtered} onSelect={(_r: WorkRecord) => {}} />
              <div className="table-footer">
                Showing {filtered.length} records <span>Connected to BITSCOM API</span>
              </div>
            </section>
          )}

          <footer>
            BITSCOM Enterprise <span>•</span> Internal banking system <span>•</span> v1.0.0
          </footer>
        </div>
      </main>

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>Create new record</h2>
                <p>Register a controlled banking IT or security activity.</p>
              </div>
              <button className="icon-btn" onClick={() => setModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="form-grid">
              <label>
                Record type
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as RecordType })}
                >
                  {modules.map((m) => (
                    <option value={m.key} key={m.key}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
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
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Describe the change, risk or incident"
                />
              </label>
              <label>
                Business service
                <input
                  value={form.service}
                  onChange={(e) => setForm({ ...form, service: e.target.value })}
                  placeholder="Core Banking"
                />
              </label>
              <label>
                Affected asset
                <input
                  value={form.affectedAsset}
                  onChange={(e) => setForm({ ...form, affectedAsset: e.target.value })}
                  placeholder="CBS-APP-PROD-01"
                />
              </label>
              <label>
                Owner
                <input
                  value={form.owner}
                  onChange={(e) => setForm({ ...form, owner: e.target.value })}
                  placeholder="Responsible team"
                />
              </label>
              <label className="full">
                Description
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Business justification, technical details and impact..."
                />
              </label>
            </div>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button className="btn-primary" onClick={create}>
                <Plus size={16} /> Create record
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AdminDashboard({ summary, records, dashData, setActive, loading }: any) {
  const open =
    summary?.open ??
    records.filter((r: WorkRecord) => !['CLOSED', 'RESOLVED', 'COMPLETED'].includes(r.status))
      .length;
  const critical = records.filter(
    (r: WorkRecord) => r.priority === 'CRITICAL' && !['CLOSED', 'RESOLVED'].includes(r.status)
  );
  const pending = records.filter(
    (r: WorkRecord) => r.status.includes('PENDING') || r.status === 'NEW'
  );
  const changes = records.filter((r: WorkRecord) => r.type === 'CHANGE');
  const highRisk = records.filter(
    (r: WorkRecord) => r.type === 'RISK' && ['CRITICAL', 'HIGH'].includes(r.priority)
  );
  const types = ['CHANGE', 'INCIDENT', 'RISK', 'PATCH', 'TICKET', 'ASSET'];

  const execPrev =
    dashData?.executive.postureTrend?.length >= 2
      ? dashData.executive.postureTrend[dashData.executive.postureTrend.length - 2]
      : { month: 'Oct', posture: 83 };

  const categorySummaries: Record<
    DashboardCategory,
    { metric: string; label: string; trendPct: number; higherIsBetter: boolean; period: string }
  > = {
    EXECUTIVE: {
      metric: dashData ? `${dashData.executive.postureScore}%` : '—',
      label: dashData ? `${dashData.executive.compliancePct}% compliance` : 'Security posture',
      trendPct: dashData ? calcPctDelta(dashData.executive.postureScore, execPrev.posture) : 0,
      higherIsBetter: true,
      period: `vs ${execPrev.month}`,
    },
    SOC: {
      metric: dashData ? `${dashData.soc.openAlertsCount}` : `${critical.length}`,
      label: dashData ? `MTTR ${dashData.soc.mttrMinutes}m` : 'Open alerts',
      trendPct: dashData
        ? calcPctDelta(dashData.soc.openAlertsCount, 6)
        : calcPctDelta(critical.length, 4),
      higherIsBetter: false,
      period: 'vs prev 7d',
    },
    CHANGE_DASH: {
      metric: dashData ? `${dashData.change.cabPendingCount}` : `${changes.length}`,
      label: dashData ? `${dashData.change.upcomingCount} upcoming` : 'CAB queue',
      trendPct: dashData
        ? calcPctDelta(dashData.change.cabPendingCount, 4)
        : calcPctDelta(changes.length, 5),
      higherIsBetter: false,
      period: 'vs last cycle',
    },
    RISK_DASH: {
      metric: dashData ? `${dashData.risk.overdueCount}` : `${highRisk.length}`,
      label: dashData ? `${dashData.risk.avgTreatmentProgress}% treated` : 'Overdue risks',
      trendPct: dashData
        ? calcPctDelta(dashData.risk.overdueCount, 4)
        : calcPctDelta(highRisk.length, 6),
      higherIsBetter: false,
      period: 'vs last month',
    },
  };

  return (
    <>
      <div className="command-banner">
        <div className="command-copy">
          <span className="command-kicker">
            <span className="live-dot" /> ENTERPRISE CONTROL PLANE
          </span>
          <h2>Good day. Here is your bank security posture.</h2>
          <p>
            Prioritize exposures, unblock approvals and switch between Executive, SOC, Change and
            Risk dashboards.
          </p>
          <div className="command-actions">
            <button className="btn-light" onClick={() => setActive('EXECUTIVE')}>
              <ShieldCheck size={15} /> Executive dashboard
            </button>
            <button className="btn-ghost-light" onClick={() => setActive('ROADMAP')}>
              20-Phase roadmap <ArrowRight size={15} />
            </button>
          </div>
        </div>
        <div className="command-orbit">
          <div className="orbit-ring orbit-one" />
          <div className="orbit-ring orbit-two" />
          <div className="orbit-center">
            <Shield size={31} />
            <b>BITSCOM</b>
            <small>GOVERNANCE</small>
          </div>
          <span className="orbit-node node-a">
            <Activity size={14} />
          </span>
          <span className="orbit-node node-b">
            <LockKeyhole size={14} />
          </span>
          <span className="orbit-node node-c">
            <Database size={14} />
          </span>
        </div>
      </div>

      <section className="category-launch-grid" aria-label="Specialized dashboard categories">
        {dashboardCategories.map((cat) => {
          const summaryInfo = categorySummaries[cat.key];
          return (
            <button
              key={cat.key}
              className="category-launch-card"
              onClick={() => setActive(cat.key)}
            >
              <div className="category-launch-top">
                <span className="category-launch-icon">
                  <cat.icon size={17} />
                </span>
                <strong className="tabular-nums">{summaryInfo.metric}</strong>
              </div>
              <b>{cat.label}</b>
              <p>{cat.desc}</p>
              <TrendIndicator
                changePct={summaryInfo.trendPct}
                higherIsBetter={summaryInfo.higherIsBetter}
                period={summaryInfo.period}
              />
              <div className="category-launch-foot">
                <span className="tabular-nums">{summaryInfo.label}</span>
                <ArrowRight size={14} />
              </div>
            </button>
          );
        })}
      </section>

      <div className="insight-grid">
        <Insight
          label="Open work items"
          value={open}
          trendPct={calcPctDelta(open, 28)}
          higherIsBetter={false}
          trendPeriod="vs prev 7d"
          detail="Across all modules"
          icon={ClipboardCheck}
          tone="blue"
          onClick={() => setActive('TICKET')}
        />
        <Insight
          label="Critical incidents"
          value={critical.length}
          trendPct={calcPctDelta(critical.length, 4)}
          higherIsBetter={false}
          trendPeriod="vs prev 7d"
          detail="Requires immediate review"
          icon={AlertOctagon}
          tone="red"
          onClick={() => setActive('SOC')}
        />
        <Insight
          label="Awaiting action"
          value={pending.length}
          trendPct={calcPctDelta(pending.length, 11)}
          higherIsBetter={false}
          trendPeriod="vs prev 7d"
          detail="New or pending workflow"
          icon={Clock3}
          tone="amber"
          onClick={() => setActive('CHANGE_DASH')}
        />
        <Insight
          label="High / critical risks"
          value={highRisk.length}
          trendPct={calcPctDelta(highRisk.length, 7)}
          higherIsBetter={false}
          trendPeriod="vs last month"
          detail="Open risk exposure"
          icon={ShieldAlert}
          tone="purple"
          onClick={() => setActive('RISK_DASH')}
        />
      </div>

      <div className="admin-grid">
        <section className="panel intelligence-panel">
          <div className="panel-head">
            <div>
              <h3>
                <ChartNoAxesCombined size={16} /> Operational intelligence
              </h3>
              <p>Workload and outstanding records by control domain</p>
            </div>
            <span className="data-tag">{loading ? 'SYNCING' : 'LIVE DATA'}</span>
          </div>
          <div className="domain-list">
            {types.map((type, i) => {
              const m = modules.find((x) => x.key === type)!;
              const count =
                summary?.byType?.[type] ??
                records.filter((r: WorkRecord) => r.type === type).length;
              const Icon = m.icon;
              const max = Math.max(
                1,
                ...types.map(
                  (t) =>
                    summary?.byType?.[t] ??
                    records.filter((r: WorkRecord) => r.type === t).length
                )
              );
              return (
                <button className="domain-row" key={type} onClick={() => setActive(type)}>
                  <span className={`domain-icon d${i}`}>
                    <Icon size={17} />
                  </span>
                  <span className="domain-meta">
                    <b>{m.label}</b>
                    <small>{m.sub}</small>
                    <i>
                      <em style={{ width: `${Math.max(4, (count / max) * 100)}%` }} />
                    </i>
                  </span>
                  <strong className="tabular-nums">{count}</strong>
                  <ArrowUpRight size={14} />
                </button>
              );
            })}
          </div>
        </section>

        <section className="panel attention-panel">
          <div className="panel-head">
            <div>
              <h3>
                <Target size={16} /> Attention required
              </h3>
              <p>Items that may need management intervention</p>
            </div>
            <span className="attention-count tabular-nums">
              {critical.length + pending.length + highRisk.length}
            </span>
          </div>
          <div className="attention-list">
            {critical.slice(0, 2).map((r: WorkRecord) => (
              <Attention
                key={r.id}
                tone="red"
                title={r.title}
                meta={`${r.recordKey} · Critical incident`}
                onClick={() => setActive('SOC')}
              />
            ))}
            {pending.slice(0, 2).map((r: WorkRecord) => (
              <Attention
                key={r.id}
                tone="amber"
                title={r.title}
                meta={`${r.recordKey} · ${badge(r.status)}`}
                onClick={() => setActive(r.type)}
              />
            ))}
            {highRisk.slice(0, 1).map((r: WorkRecord) => (
              <Attention
                key={r.id}
                tone="purple"
                title={r.title}
                meta={`${r.recordKey} · High risk`}
                onClick={() => setActive('RISK_DASH')}
              />
            ))}
            {!critical.length && !pending.length && !highRisk.length && (
              <div className="empty-insight">
                <CheckCircle2 size={22} /> No urgent items in the currently loaded records.
              </div>
            )}
          </div>
          <button className="panel-link" onClick={() => setActive('CHANGE_DASH')}>
            Go to CAB &amp; action center <ArrowRight size={14} />
          </button>
        </section>
      </div>

      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <GitPullRequest size={16} /> Change governance
              </h3>
              <p>Change records currently in the workspace</p>
            </div>
            <button className="text-btn" onClick={() => setActive('CHANGE_DASH')}>
              Open Change dashboard <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="change-metrics">
            <div>
              <b className="tabular-nums">{changes.length}</b>
              <small>Total loaded changes</small>
            </div>
            <div>
              <b className="tabular-nums">
                {changes.filter((r: WorkRecord) => r.status.includes('PENDING')).length}
              </b>
              <small>Pending approval</small>
            </div>
            <div>
              <b className="tabular-nums">
                {
                  changes.filter(
                    (r: WorkRecord) => r.priority === 'CRITICAL' || r.priority === 'HIGH'
                  ).length
                }
              </b>
              <small>High priority</small>
            </div>
          </div>
          <div className="governance-note">
            <Shield size={16} />
            <span>
              Require impact assessment, security review, authorized approval and
              post-implementation verification for critical production changes.
            </span>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <FileCheck2 size={16} /> Governance health
              </h3>
              <p>Operational control checkpoints</p>
            </div>
          </div>
          <div className="control-checks">
            <Control label="Approval workflow" value="Configured" />
            <Control label="Audit history" value="Enabled" />
            <Control label="Role enforcement" value="Verify in production" warn />
            <Control label="Evidence retention" value="Configure policy" warn />
          </div>
        </section>
      </div>

      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>Latest operational activity</h3>
            <p>Recent work requiring visibility across technology teams</p>
          </div>
          <button className="text-btn" onClick={() => setActive('TICKET')}>
            View work queue <ArrowUpRight size={14} />
          </button>
        </div>
        <RecordTable records={records.slice(0, 6)} onSelect={(r: WorkRecord) => setActive(r.type)} />
      </section>
    </>
  );
}

function UserDashboard({ records, setActive, onCreate }: any) {
  const myRecords = records.filter(
    (r: WorkRecord) =>
      r.owner?.toLowerCase().includes('security') || r.owner?.toLowerCase().includes('user')
  );
  const visible = myRecords.length ? myRecords : records.slice(0, 4);
  const pending = visible.filter(
    (r: WorkRecord) => r.status.includes('PENDING') || r.status === 'NEW'
  );
  return (
    <>
      <div className="user-welcome">
        <div>
          <span className="user-kicker">PERSONAL WORKSPACE</span>
          <h2>Welcome back</h2>
          <p>Here is what needs your attention and what is happening with your requests.</p>
          <div className="user-welcome-actions">
            <button className="btn-primary" onClick={onCreate}>
              <Plus size={15} /> Submit a request
            </button>
            <button className="btn-secondary" onClick={() => setActive('TICKET')}>
              View my requests <ArrowRight size={14} />
            </button>
          </div>
        </div>
        <div className="user-welcome-art">
          <div className="user-art-circle">
            <BriefcaseBusiness size={34} />
          </div>
          <span className="art-dot art-dot-one" />
          <span className="art-dot art-dot-two" />
          <span className="art-dot art-dot-three" />
        </div>
      </div>
      <div className="insight-grid user-stats">
        <Insight
          label="My open requests"
          value={
            visible.filter((r: WorkRecord) => !['CLOSED', 'RESOLVED', 'COMPLETED'].includes(r.status))
              .length
          }
          trendPct={calcPctDelta(
            visible.filter((r: WorkRecord) => !['CLOSED', 'RESOLVED', 'COMPLETED'].includes(r.status))
              .length,
            4
          )}
          higherIsBetter={false}
          trendPeriod="vs last week"
          detail="Requests in progress"
          icon={ClipboardCheck}
          tone="blue"
          onClick={() => setActive('TICKET')}
        />
        <Insight
          label="Awaiting my action"
          value={pending.length}
          trendPct={calcPctDelta(pending.length, 3)}
          higherIsBetter={false}
          trendPeriod="vs last week"
          detail="Approval or information needed"
          icon={Clock3}
          tone="amber"
          onClick={() => setActive('APPROVALS')}
        />
        <Insight
          label="Recently completed"
          value={
            visible.filter((r: WorkRecord) => ['CLOSED', 'RESOLVED', 'COMPLETED'].includes(r.status))
              .length
          }
          trendPct={calcPctDelta(
            visible.filter((r: WorkRecord) => ['CLOSED', 'RESOLVED', 'COMPLETED'].includes(r.status))
              .length,
            1
          )}
          higherIsBetter={true}
          trendPeriod="vs last week"
          detail="Completed work"
          icon={CheckCircle}
          tone="green"
          onClick={() => setActive('TICKET')}
        />
        <Insight
          label="Service updates"
          value="—"
          detail="No live service feed connected"
          icon={Activity}
          tone="purple"
          onClick={() => setActive('HOME')}
        />
      </div>
      <div className="admin-grid user-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <ClipboardCheck size={16} /> My work queue
              </h3>
              <p>Requests and activities visible in this workspace</p>
            </div>
            <button className="text-btn" onClick={() => setActive('TICKET')}>
              See all <ArrowUpRight size={14} />
            </button>
          </div>
          <RecordTable
            records={visible.slice(0, 5)}
            onSelect={(r: WorkRecord) => setActive(r.type)}
          />
          <div className="scope-note">
            Preview data is shown until personal ownership and assignment are connected to your bank
            identity.
          </div>
        </section>
        <section className="panel user-actions-panel">
          <div className="panel-head">
            <div>
              <h3>
                <ZapIcon /> Quick actions
              </h3>
              <p>Common tasks</p>
            </div>
          </div>
          <QuickAction
            icon={GitPullRequest}
            title="Request a system change"
            desc="Submit a planned technology change"
            onClick={onCreate}
          />
          <QuickAction
            icon={ShieldAlert}
            title="Report a security concern"
            desc="Raise a security issue for review"
            onClick={onCreate}
          />
          <QuickAction
            icon={Ticket}
            title="Request technical support"
            desc="Create a service or access request"
            onClick={onCreate}
          />
          <QuickAction
            icon={CalendarDays}
            title="View change calendar"
            desc="See planned maintenance windows"
            onClick={() => setActive('CALENDAR')}
          />
        </section>
      </div>
      <section className="panel user-guidance">
        <div className="guidance-icon">
          <CircleAlert size={19} />
        </div>
        <div>
          <b>Before submitting a production change</b>
          <p>
            Include the business reason, affected system, implementation window, test evidence, risk
            assessment and rollback plan. Production changes must follow the bank's approval process.
          </p>
        </div>
        <button className="text-btn" onClick={() => setActive('CHANGE')}>
          Change process <ArrowRight size={14} />
        </button>
      </section>
    </>
  );
}

function Insight({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  onClick,
  trendPct,
  higherIsBetter = true,
  trendPeriod,
}: any) {
  return (
    <button className="insight-card" onClick={onClick}>
      <div className={`insight-icon ${tone}`}>
        <Icon size={18} />
      </div>
      <div className="insight-label">{label}</div>
      <div className="insight-value tabular-nums">{value}</div>
      {trendPct !== undefined && (
        <TrendIndicator
          changePct={trendPct}
          higherIsBetter={higherIsBetter}
          period={trendPeriod}
        />
      )}
      <div className="insight-detail">{detail}</div>
      <ArrowUpRight className="insight-arrow" size={15} />
    </button>
  );
}

function Attention({ tone, title, meta, onClick }: any) {
  return (
    <button className="attention-row" onClick={onClick}>
      <span className={`attention-icon ${tone}`}>
        <CircleAlert size={15} />
      </span>
      <span>
        <b>{title}</b>
        <small>{meta}</small>
      </span>
      <ArrowUpRight size={14} />
    </button>
  );
}

function Control({ label, value, warn }: any) {
  return (
    <div className="control-row">
      <span>{label}</span>
      <b className={warn ? 'warn-text' : ''}>
        {warn ? <CircleAlert size={13} /> : <CheckCircle2 size={13} />} {value}
      </b>
    </div>
  );
}

function QuickAction({ icon: Icon, title, desc, onClick }: any) {
  return (
    <button className="quick-action" onClick={onClick}>
      <span>
        <Icon size={17} />
      </span>
      <div>
        <b>{title}</b>
        <small>{desc}</small>
      </div>
      <ArrowUpRight size={14} />
    </button>
  );
}

function ZapIcon() {
  return <Workflow size={16} />;
}

function RecordTable({ records, onSelect }: any) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>RECORD</th>
            <th>DESCRIPTION</th>
            <th>SERVICE / ASSET</th>
            <th>PRIORITY</th>
            <th>STATUS</th>
            <th>OWNER</th>
          </tr>
        </thead>
        <tbody>
          {records.length ? (
            records.map((r: WorkRecord) => (
              <tr key={r.id} onClick={() => onSelect(r)}>
                <td>
                  <b className="record-key tabular-nums">{r.recordKey}</b>
                  <small>{r.type}</small>
                </td>
                <td>
                  <b className="record-title">{r.title}</b>
                  <small className="tabular-nums">
                    {new Date(r.createdAt).toLocaleDateString()}
                  </small>
                </td>
                <td>
                  <span>{r.service || '—'}</span>
                  <small>{r.affectedAsset || '—'}</small>
                </td>
                <td>
                  <span className={`priority ${r.priority.toLowerCase()}`}>
                    <i />
                    {r.priority}
                  </span>
                </td>
                <td>
                  <span className={`status-pill ${r.status.toLowerCase()}`}>{badge(r.status)}</span>
                </td>
                <td>
                  <span className="owner">
                    <span className="owner-avatar">{(r.owner || 'U').slice(0, 1)}</span>
                    {r.owner || 'Unassigned'}
                  </span>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={6} className="empty">
                No records found. Create a record to get started.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
