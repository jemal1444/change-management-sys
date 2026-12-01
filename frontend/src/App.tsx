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
  CheckCircle,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  Clock3,
  CloudCog,
  FileWarning,
  Filter,
  Flame,
  GitBranch,
  GitPullRequest,
  Layers,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  PackageCheck,
  Plus,
  Search,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {
  AuthUser,
  clearSessionToken,
  getAuthStatus,
  logoutSession,
  READ_ONLY_ROLES,
} from './auth';
import { AuthScreen } from './AuthScreen';
import {
  actOnSocAlert,
  createRecord,
  DashboardCategoriesData,
  getDashboardCategories,
  getRecords,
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
  advanceWorkflowStep,
  decideSecurityException,
  EnterpriseOverviewData,
  getEnterpriseOverview,
  remediateVulnerability,
  runAutomationRule,
  toggleAutomationRule,
  toggleReadinessGate,
  updateAuditFinding,
  WorkflowEntityDomain,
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
  SlaEscalationView,
  VulnerabilityView,
} from './EnterpriseModules';
import { MainCommandDashboard } from './MainCommandDashboard';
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

function getDefaultViewForRole(role: string): string {
  if (role === 'IS Security Officer' || role === 'Incident Responder') return 'SOC';
  if (role === 'Change Manager' || role === 'CAB Member') return 'CHANGE_DASH';
  if (role === 'Risk Owner') return 'RISK_DASH';
  if (role === 'Internal Auditor') return 'COMPLIANCE';
  if (role === 'Executive') return 'EXECUTIVE';
  return 'HOME';
}

const nav = [
  {
    label: 'Dashboards & Executive',
    items: [
      { label: 'Command center', icon: LayoutDashboard, key: 'HOME' },
      { label: 'Executive dashboard', icon: ShieldCheck, key: 'EXECUTIVE' },
      { label: 'SOC dashboard', icon: Flame, key: 'SOC' },
      { label: 'Change dashboard', icon: GitPullRequest, key: 'CHANGE_DASH' },
      { label: 'Risk dashboard', icon: ShieldAlert, key: 'RISK_DASH' },
    ],
  },
  {
    label: 'Service Operations',
    items: [
      { label: 'Change management', icon: GitPullRequest, key: 'CHANGE' },
      { label: 'Incident management', icon: AlertOctagon, key: 'INCIDENT' },
      { label: 'Security ticketing', icon: Ticket, key: 'TICKET' },
      { label: 'Problem management', icon: GitBranch, key: 'PROBLEMS' },
      { label: 'Change calendar', icon: CalendarClock, key: 'CALENDAR' },
    ],
  },
  {
    label: 'Governance & Risk',
    items: [
      { label: 'Risk management', icon: ShieldAlert, key: 'RISK' },
      { label: 'Compliance & audit', icon: Shield, key: 'COMPLIANCE' },
      { label: 'Audit evidence', icon: FileWarning, key: 'AUDIT' },
      { label: 'My approvals', icon: ClipboardCheck, key: 'APPROVALS' },
      { label: 'SLA & escalations', icon: Clock3, key: 'SLA' },
    ],
  },
  {
    label: 'Technical Security',
    items: [
      { label: 'Patch management', icon: PackageCheck, key: 'PATCH' },
      { label: 'Vulnerability management', icon: Bug, key: 'VULNERABILITIES' },
      { label: 'Asset & CMDB', icon: Boxes, key: 'ASSET' },
      { label: 'Security operations', icon: ShieldCheck, key: 'SECURITY_OPS' },
    ],
  },
  {
    label: 'Platform & Delivery',
    items: [
      { label: 'Identity & SoD', icon: Users, key: 'IDENTITY' },
      { label: 'Integrations & SOAR', icon: CloudCog, key: 'INTEGRATIONS' },
      { label: '20-Phase roadmap', icon: Layers, key: 'ROADMAP' },
      { label: 'Enterprise suite', icon: Boxes, key: 'ENTERPRISE_SUITE' },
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
  const [authLoading, setAuthLoading] = useState(true);
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [active, setActive] = useState('HOME');
  const [viewRole, setViewRole] = useState<'ADMIN' | 'USER'>('ADMIN');
  const [records, setRecords] = useState<WorkRecord[]>(demo);
  const [dashData, setDashData] = useState<DashboardCategoriesData | null>(null);
  const [enterpriseData, setEnterpriseData] = useState<EnterpriseOverviewData | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [modal, setModal] = useState(false);
  const [showNotif, setShowNotif] = useState(false);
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

  const isReadOnlyUser = authUser ? READ_ONLY_ROLES.has(authUser.role) : false;
  const activePersona = authUser?.role || 'Authenticated User';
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

  useEffect(() => {
    let live = true;
    getAuthStatus()
      .then((st) => {
        if (!live) return;
        setBootstrapRequired(st.bootstrapRequired);
        if (st.authenticated && st.user) {
          setAuthUser(st.user);
          setViewRole(st.user.role === 'Change Requester' ? 'USER' : 'ADMIN');
        }
      })
      .catch(() => {
        if (live) setError('Unable to reach BITSCOM authentication service.');
      })
      .finally(() => {
        if (live) setAuthLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!authUser) return;
    try {
      const [p, d, ent] = await Promise.all([
        getRecords(current?.key, search),
        getDashboardCategories(),
        getEnterpriseOverview(),
      ]);
      setRecords(p.content);
      setDashData(d);
      setEnterpriseData(ent);
      setError('');
    } catch (err: any) {
      if (String(err?.message || '').includes('401')) {
        clearSessionToken();
        setAuthUser(null);
      } else {
        setError('Unable to load live BITSCOM operational data.');
      }
    }
  }, [authUser, current?.key, search]);

  useEffect(() => {
    if (!authUser) return;
    let live = true;
    Promise.all([
      getRecords(current?.key, search),
      getDashboardCategories(),
      getEnterpriseOverview(),
    ])
      .then(([p, d, ent]) => {
        if (live) {
          setRecords(p.content);
          setDashData(d);
          setEnterpriseData(ent);
          setError('');
        }
      })
      .catch((err: any) => {
        if (live) {
          if (String(err?.message || '').includes('401')) {
            clearSessionToken();
            setAuthUser(null);
          } else {
            setError('Unable to load live BITSCOM operational data.');
          }
        }
      });
    return () => {
      live = false;
    };
  }, [authUser, active, current?.key]);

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

  const handleAdvanceWorkflow = async (
    domain: WorkflowEntityDomain,
    id: string | number,
    stepIndex: number
  ) => {
    setBusyId(String(id));
    try {
      await advanceWorkflowStep(domain, id, stepIndex);
      await loadWorkspaceData();
    } catch {
      setError('Unable to update workflow stage.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLogout = async () => {
    await logoutSession();
    setAuthUser(null);
    setEnterpriseData(null);
    setDashData(null);
    setActive('HOME');
    const st = await getAuthStatus().catch(() => null);
    if (st) setBootstrapRequired(st.bootstrapRequired);
  };

  const openCreateFor = (type: RecordType) => {
    if (isReadOnlyUser) {
      setError(`Role '${activePersona}' has read-only governance access.`);
      return;
    }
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
      SLA: 'Shared SLA & Escalation Ladder',
      CALENDAR: 'Change calendar & blackout windows',
      VULNERABILITIES: 'Vulnerability management',
      PROBLEMS: 'Problem management',
      SECURITY_OPS: 'Security operations',
      COMPLIANCE: 'Compliance & audit',
      AUDIT: 'Audit evidence & findings',
      INTEGRATIONS: 'Integrations & automation',
      DEPLOYMENT: 'On-premises deployment & live operations',
    } as Record<string, string>)[active] ||
    'Command center';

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

  const notifications = enterpriseData?.notifications || [];
  const pendingApprovalsBadge =
    enterpriseData?.myApprovals.length ??
    dashData?.change.cabPendingCount ??
    records.filter((r) => r.status.includes('PENDING')).length;

  if (authLoading) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <div className="auth-brand">
            <div className="brand-mark">
              <Shield size={22} />
            </div>
            <div>
              <strong>BITSCOM</strong>
              <small>VERIFYING SECURITY SESSION</small>
            </div>
          </div>
          <p className="cat-meta-text" style={{ marginTop: 16 }}>
            Checking built-in RBAC session &amp; database readiness...
          </p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <AuthScreen
        bootstrapRequired={bootstrapRequired}
        onAuthenticated={(u) => {
          setAuthUser(u);
          setBootstrapRequired(false);
          setViewRole(u.role === 'Change Requester' ? 'USER' : 'ADMIN');
          setActive(getDefaultViewForRole(u.role));
        }}
      />
    );
  }

  const initials = (authUser.displayName || authUser.email || 'US')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'US';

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
            <span>{authUser.mfaEnabled ? 'MFA Verified Session' : 'Session Authenticated'}</span>
            <i />
          </div>
          <button className="nav-item" onClick={() => setActive('IDENTITY')}>
            <Settings size={18} />
            <span>Identity &amp; MFA</span>
          </button>
          <div className="profile">
            <div className="avatar">{initials}</div>
            <div className="profile-info">
              <b>{authUser.displayName}</b>
              <small>{authUser.role}</small>
            </div>
            <button
              className="icon-btn"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={15} />
            </button>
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
            <div className="session-badge" title={`Authenticated as ${authUser.email}`}>
              <strong>{authUser.role}</strong>
              <span>{authUser.mfaEnabled ? 'TOTP MFA' : 'Enroll MFA'}</span>
            </div>
            <div className="environment">
              <i /> {isReadOnlyUser ? 'Read-only Auditor' : viewRole === 'ADMIN' ? 'Production live' : 'User workspace'}
            </div>
            <button
              className="icon-btn notification"
              onClick={() => setShowNotif(true)}
              aria-label="Open shared notification center"
            >
              <Bell size={18} />
              {notifications.length > 0 && <span>{notifications.length}</span>}
            </button>
            <button
              className="icon-btn"
              onClick={handleLogout}
              title={`Sign out (${authUser.email})`}
              aria-label="Sign out of session"
            >
              <LogOut size={16} />
            </button>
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
              {!isReadOnlyUser && (
                <button className="btn-primary" onClick={() => setModal(true)}>
                  <Plus size={17} /> {viewRole === 'ADMIN' ? 'Create record' : 'Submit request'}
                </button>
              )}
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
              <MainCommandDashboard
                records={records}
                dashData={dashData}
                enterpriseData={enterpriseData}
                setActive={setActive}
                onAlertAction={handleAlertAction}
                busyId={busyId}
                roleLabel={activePersona}
              />
            ) : active === 'EXECUTIVE' && dashData ? (
              <ExecutiveDashboard data={dashData.executive} onNavigate={setActive} />
            ) : active === 'SOC' && dashData ? (
              <SocDashboard
                data={dashData.soc}
                onAlertAction={handleAlertAction}
                onUpdateIncidentStatus={handleUpdateIncidentStatus}
                onAdvanceWorkflow={handleAdvanceWorkflow}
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
                onAdvanceWorkflow={(id, step) => handleAdvanceWorkflow('RECORD', id, step)}
                busyId={busyId}
              />
            ) : (
              <MainCommandDashboard
                records={records}
                dashData={dashData}
                enterpriseData={enterpriseData}
                setActive={setActive}
                onAlertAction={handleAlertAction}
                busyId={busyId}
                roleLabel={activePersona}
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
            <IdentitySodView
              data={enterpriseData}
              authUser={authUser}
              onUserUpdated={(updated) => setAuthUser(updated)}
              onReload={loadWorkspaceData}
            />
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
          ) : active === 'SLA' ? (
            <SlaEscalationView onNavigate={setActive} />
          ) : (active === 'CALENDAR' || active === 'CHANGE') && enterpriseData ? (
            <ChangeWorkspaceView
              data={enterpriseData}
              mode={active === 'CALENDAR' ? 'CALENDAR' : 'CHANGE'}
              onReload={loadWorkspaceData}
              onAdvanceWorkflow={handleAdvanceWorkflow}
              onNavigate={setActive}
              busyId={busyId}
            />
          ) : active === 'ASSET' && enterpriseData ? (
            <CmdbDependencyView
              data={enterpriseData}
              onAdvanceWorkflow={handleAdvanceWorkflow}
              busyId={busyId}
            />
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
              onAdvanceWorkflow={handleAdvanceWorkflow}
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
              onAdvanceWorkflow={handleAdvanceWorkflow}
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
              onAdvanceWorkflow={handleAdvanceWorkflow}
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
              onAdvanceWorkflow={handleAdvanceWorkflow}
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
              onAdvanceWorkflow={(id, step) => handleAdvanceWorkflow('RECORD', id, step)}
              onCreateNew={() => openCreateFor('INCIDENT')}
              onNavigate={setActive}
              busyId={busyId}
            />
          ) : active === 'RISK' && dashData ? (
            <RiskDashboard
              data={dashData.risk}
              onUpdateTreatment={handleRiskTreatment}
              onAdvanceWorkflow={(id, step) => handleAdvanceWorkflow('RECORD', id, step)}
              onCreateRisk={() => openCreateFor('RISK')}
              busyId={busyId}
            />
          ) : active === 'PATCH' ? (
            <PatchManagementDashboard
              records={records}
              onUpdateStatus={handleUpdateIncidentStatus}
              onAdvanceWorkflow={(id, step) => handleAdvanceWorkflow('RECORD', id, step)}
              onCreateNew={() => openCreateFor('PATCH')}
              onNavigate={setActive}
              busyId={busyId}
            />
          ) : active === 'TICKET' ? (
            <SecurityTicketingDashboard
              records={records}
              onUpdateStatus={handleUpdateIncidentStatus}
              onAdvanceWorkflow={(id, step) => handleAdvanceWorkflow('RECORD', id, step)}
              onCreateNew={() => openCreateFor('TICKET')}
              onNavigate={setActive}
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

      {showNotif && (
        <div
          className="notif-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowNotif(false)}
        >
          <aside className="notif-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="notif-drawer-head">
              <div>
                <h3>Shared Notification Center</h3>
                <p className="cat-meta-text tabular-nums">
                  {notifications.length} cross-module alerts, approvals &amp; SLA events
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowNotif(false)}
                aria-label="Close notifications"
              >
                <X size={18} />
              </button>
            </div>
            <div className="notif-drawer-body">
              {notifications.length ? (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className="notif-card"
                    onClick={() => {
                      setActive(n.target);
                      setShowNotif(false);
                    }}
                  >
                    <div className="notif-card-top">
                      <span
                        className={`status-pill ${
                          n.severity === 'CRITICAL'
                            ? 'open'
                            : n.severity === 'HIGH'
                            ? 'pending_approval'
                            : 'in_progress'
                        }`}
                      >
                        {n.severity}
                      </span>
                      <span className="record-key">{n.module}</span>
                      <small className="cat-meta-text tabular-nums">
                        {new Date(n.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </small>
                    </div>
                    <b>{n.title}</b>
                    <p>{n.detail}</p>
                  </button>
                ))
              ) : (
                <div className="empty-insight">
                  No active notifications or SLA warnings.
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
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
          trendPct={0}
          higherIsBetter={true}
          trendPeriod="stable"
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
