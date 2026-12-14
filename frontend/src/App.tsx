import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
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
  Code2,
  Cpu,
  Database,
  DatabaseBackup,
  FileCheck2,
  FileText,
  FileWarning,
  Filter,
  Flame,
  GitBranch,
  GitPullRequest,
  Globe,
  HardDrive,
  HeartPulse,
  KeyRound,
  Layers,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Network,
  PackageCheck,
  Plus,
  Radar,
  Rocket,
  Search,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Ticket,
  Users,
  Wallet,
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
import { getPlatformState, PlatformStateData } from './platformApi';
import { ServiceTaskRecordModal } from './components/ServiceTaskRecordModal';
import { getServiceTaskSchema } from './serviceTaskSchemas';
import { ExecutiveIntelligenceSubViews } from './components/DomainExecutiveViews';
import {
  ControlLibraryView,
  ItRiskAssessmentView,
  MajorIncidentsView,
  PolicyManagementView,
  RegulatoryCalendarView,
  ReleaseManagementView,
  ServiceCatalogView,
  ServiceRequestsView,
} from './components/DomainItsmGrcViews';
import { DomainCyberInfraVulnIamView } from './components/DomainCyberInfraVulnIamViews';
import { DomainResilienceDevVendorAutoKnowView } from './components/DomainResilienceDevVendorAutoKnowViews';
import { RoadmapPhasesView } from './RoadmapPhasesView';
import { OnPremDeploymentView } from './OnPremDeploymentView';
import {
  ChangeWorkspaceView,
  CmdbDependencyView,
  ComplianceAuditView,
  EnterpriseSuiteView,
  EvidenceVaultView,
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
    label: '01. Executive Intelligence',
    items: [
      { label: 'Command center', icon: LayoutDashboard, key: 'HOME' },
      { label: 'Executive dashboard', icon: ShieldCheck, key: 'EXECUTIVE' },
      { label: 'CIO / CTO dashboard', icon: Cpu, key: 'CIO_DASH' },
      { label: 'CISO security posture', icon: Shield, key: 'CISO_DASH' },
      { label: 'SOC dashboard', icon: Flame, key: 'SOC' },
      { label: 'Change dashboard', icon: GitPullRequest, key: 'CHANGE_DASH' },
      { label: 'Risk intelligence', icon: ShieldAlert, key: 'RISK_DASH' },
    ],
  },
  {
    label: '02. IT Service Management',
    items: [
      { label: 'Service catalog', icon: Layers, key: 'SERVICE_CATALOG' },
      { label: 'Incident management', icon: AlertOctagon, key: 'INCIDENT' },
      { label: 'Major incidents & PIR', icon: Flame, key: 'MAJOR_INCIDENTS' },
      { label: 'Problem management', icon: GitBranch, key: 'PROBLEMS' },
      { label: 'Change management', icon: GitPullRequest, key: 'CHANGE' },
      { label: 'Change calendar', icon: CalendarClock, key: 'CALENDAR' },
      { label: 'Release management', icon: Rocket, key: 'RELEASE_MGMT' },
      { label: 'Service requests', icon: ClipboardCheck, key: 'SERVICE_REQUESTS' },
      { label: 'SLA management', icon: Clock3, key: 'SLA' },
    ],
  },
  {
    label: '03. Governance & Compliance',
    items: [
      { label: 'Enterprise risk', icon: ShieldAlert, key: 'RISK' },
      { label: 'IT risk assessment (RCSA)', icon: Activity, key: 'IT_RISK_ASSESSMENT' },
      { label: 'Compliance management', icon: Shield, key: 'COMPLIANCE' },
      { label: 'Audit management', icon: FileWarning, key: 'AUDIT' },
      { label: 'Evidence repository', icon: LockKeyhole, key: 'EVIDENCE_VAULT' },
      { label: 'Policy management', icon: FileText, key: 'POLICY_MGMT' },
      { label: 'Control library', icon: ShieldCheck, key: 'CONTROL_LIBRARY' },
      { label: 'Regulatory calendar', icon: CalendarDays, key: 'REG_CALENDAR' },
      { label: 'My approvals', icon: ClipboardCheck, key: 'APPROVALS' },
    ],
  },
  {
    label: '04. Cybersecurity Operations',
    items: [
      { label: 'SOC operations', icon: ShieldCheck, key: 'SECURITY_OPS' },
      { label: 'SIEM management', icon: Radar, key: 'SIEM_MGMT' },
      { label: 'SOAR automation', icon: Terminal, key: 'SOAR_AUTOMATION' },
      { label: 'Threat intelligence', icon: ShieldAlert, key: 'THREAT_INTEL' },
      { label: 'Security investigations', icon: FileWarning, key: 'SEC_INVESTIGATIONS' },
      { label: 'Security ticketing', icon: Ticket, key: 'TICKET' },
      { label: 'Security awareness', icon: Users, key: 'SECURITY_AWARENESS' },
    ],
  },
  {
    label: '05. IT Infrastructure',
    items: [
      { label: 'Asset management', icon: Boxes, key: 'ASSET' },
      { label: 'CMDB service map', icon: Network, key: 'CMDB_GRAPH' },
      { label: 'Network & firewall', icon: Globe, key: 'NETWORK_MGMT' },
      { label: 'Server & EDR mgmt', icon: Server, key: 'SERVER_MGMT' },
      { label: 'Database governance', icon: Database, key: 'DATABASE_MGMT' },
      { label: 'Software & licenses', icon: Wallet, key: 'SOFTWARE_LICENSES' },
      { label: 'Infra monitoring', icon: Cpu, key: 'INFRA_MONITORING' },
    ],
  },
  {
    label: '06. Vulnerability & Patch',
    items: [
      { label: 'Vulnerability assessment', icon: Bug, key: 'VULNERABILITIES' },
      { label: 'Penetration testing', icon: ShieldAlert, key: 'PENTEST_MGMT' },
      { label: 'Patch management', icon: PackageCheck, key: 'PATCH' },
      { label: 'Config & PKI compliance', icon: HardDrive, key: 'CONFIG_COMPLIANCE' },
      { label: 'Remediation tracking', icon: Activity, key: 'REMEDIATION_TRACKING' },
      { label: 'Exposure management', icon: Globe, key: 'EXPOSURE_MGMT' },
    ],
  },
  {
    label: '07. Identity & Access',
    items: [
      { label: 'Identity & MFA', icon: Users, key: 'IDENTITY' },
      { label: 'Access governance', icon: Shield, key: 'ACCESS_GOVERNANCE' },
      { label: 'Privileged access (PAM)', icon: KeyRound, key: 'PRIVILEGED_ACCESS' },
      { label: 'MFA enforcement', icon: LockKeyhole, key: 'MFA_MGMT' },
      { label: 'Segregation of duties', icon: ShieldCheck, key: 'SOD_MATRIX' },
      { label: 'Access certification', icon: CheckCircle, key: 'ACCESS_CERTIFICATION' },
    ],
  },
  {
    label: '08. Business Resilience',
    items: [
      { label: 'Business continuity', icon: HeartPulse, key: 'BCP_MGMT' },
      { label: 'Disaster recovery', icon: Activity, key: 'DR_MGMT' },
      { label: 'Business impact (BIA)', icon: ShieldCheck, key: 'BIA_MGMT' },
      { label: 'Backup management', icon: DatabaseBackup, key: 'BACKUP_MGMT' },
      { label: 'Resilience testing', icon: CheckCircle, key: 'RESILIENCE_TESTING' },
      { label: 'Service availability', icon: Globe, key: 'SERVICE_AVAILABILITY' },
    ],
  },
  {
    label: '09. DevSecOps & Applications',
    items: [
      { label: 'Application security', icon: Code2, key: 'APP_SECURITY' },
      { label: 'Secure SDLC gates', icon: GitBranch, key: 'SECURE_SDLC' },
      { label: 'Code & container sec', icon: Bug, key: 'CODE_SECURITY' },
      { label: 'API security', icon: Globe, key: 'API_SECURITY' },
      { label: 'Release governance', icon: Rocket, key: 'RELEASE_GOVERNANCE' },
      { label: 'Config baselines', icon: HardDrive, key: 'CONFIG_BASELINES' },
    ],
  },
  {
    label: '10. Vendor & Third Parties',
    items: [
      { label: 'Vendor register', icon: BriefcaseBusiness, key: 'VENDOR_REGISTER' },
      { label: 'Due diligence', icon: ClipboardCheck, key: 'VENDOR_DUE_DILIGENCE' },
      { label: 'Third-party risk', icon: ShieldAlert, key: 'THIRD_PARTY_RISK' },
      { label: 'Contract management', icon: FileText, key: 'CONTRACT_MGMT' },
      { label: 'Vendor SLA', icon: Clock3, key: 'VENDOR_SLA' },
      { label: 'External connectivity', icon: Network, key: 'EXTERNAL_CONNECTIVITY' },
    ],
  },
  {
    label: '11. Automation & Integration',
    items: [
      { label: 'Workflow designer', icon: Workflow, key: 'WORKFLOW_DESIGNER' },
      { label: 'Integration hub', icon: CloudCog, key: 'INTEGRATIONS' },
      { label: 'API management', icon: Globe, key: 'API_MANAGEMENT' },
      { label: 'Notification center', icon: Bell, key: 'NOTIFICATION_CENTER' },
      { label: 'SOAR playbooks', icon: Terminal, key: 'SOAR_PLAYBOOKS' },
      { label: 'Scheduled jobs', icon: Clock3, key: 'SCHEDULED_JOBS' },
    ],
  },
  {
    label: '12. Knowledge & Administration',
    items: [
      { label: 'Knowledge base', icon: BookOpen, key: 'KNOWLEDGE_BASE' },
      { label: 'SOP repository', icon: FileText, key: 'SOP_REPOSITORY' },
      { label: 'Reports & analytics', icon: FileCheck2, key: 'REPORTS_ANALYTICS' },
      { label: 'User management', icon: Users, key: 'USER_MGMT' },
      { label: 'System configuration', icon: Settings, key: 'SYSTEM_CONFIG' },
      { label: 'Immutable audit trail', icon: LockKeyhole, key: 'AUDIT_TRAIL' },
      { label: 'On-prem & live ops', icon: Server, key: 'DEPLOYMENT' },
      { label: '20-Phase roadmap', icon: Layers, key: 'ROADMAP' },
      { label: 'Enterprise suite', icon: Boxes, key: 'ENTERPRISE_SUITE' },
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
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [hasRegisteredUsers, setHasRegisteredUsers] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [active, setActive] = useState('HOME');
  const [viewRole, setViewRole] = useState<'ADMIN' | 'USER'>('ADMIN');
  const [records, setRecords] = useState<WorkRecord[]>(demo);
  const [dashData, setDashData] = useState<DashboardCategoriesData | null>(null);
  const [enterpriseData, setEnterpriseData] = useState<EnterpriseOverviewData | null>(null);
  const [platformData, setPlatformData] = useState<PlatformStateData | null>(null);
  const [navSearch, setNavSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [taskSuccessNotice, setTaskSuccessNotice] = useState('');
  const [modal, setModal] = useState(false);
  const [overrideCreateType, setOverrideCreateType] = useState<RecordType | null>(null);
  const [showNotif, setShowNotif] = useState(false);
  const [mobile, setMobile] = useState(false);

  const isReadOnlyUser = authUser ? READ_ONLY_ROLES.has(authUser.role) : false;
  const activePersona = authUser?.role || 'Authenticated User';
  const current = modules.find((m) => m.key === active);
  const currentCategory = dashboardCategories.find((c) => c.key === active);
  const isDashboardView = viewRole === 'ADMIN' ? DASH_KEYS.has(active) : active === 'HOME';
  const activeTaskSchema = useMemo(() => getServiceTaskSchema(active), [active]);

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
        setEnvAdminConfigured(Boolean(st.envAdminConfigured));
        setHasRegisteredUsers(st.hasRegisteredUsers ?? true);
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
      const [p, d, ent, plat] = await Promise.all([
        getRecords(current?.key, search),
        getDashboardCategories(),
        getEnterpriseOverview(),
        getPlatformState(),
      ]);
      setRecords(p.content);
      setDashData(d);
      setEnterpriseData(ent);
      setPlatformData(plat);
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
      getPlatformState(),
    ])
      .then(([p, d, ent, plat]) => {
        if (live) {
          setRecords(p.content);
          setDashData(d);
          setEnterpriseData(ent);
          setPlatformData(plat);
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
    if (st) {
      setBootstrapRequired(st.bootstrapRequired);
      setEnvAdminConfigured(Boolean(st.envAdminConfigured));
      setHasRegisteredUsers(st.hasRegisteredUsers ?? true);
    }
  };

  const openCreateFor = (type: RecordType) => {
    if (isReadOnlyUser) {
      setError(`Role '${activePersona}' has read-only governance access.`);
      return;
    }
    setOverrideCreateType(type);
    setModal(true);
  };

  const openContextCreate = () => {
    if (isReadOnlyUser) {
      setError(`Role '${activePersona}' has read-only governance access.`);
      return;
    }
    setOverrideCreateType(null);
    setModal(true);
  };

  const allNavItems = useMemo(() => nav.flatMap((g) => g.items), []);
  const matchedNavItem = allNavItems.find((i) => i.key === active);

  const title =
    current?.label ||
    currentCategory?.label ||
    matchedNavItem?.label ||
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
      AUDIT: 'Audit findings & remediation',
      EVIDENCE_VAULT: 'Protected Evidence Vault',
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
        envAdminConfigured={envAdminConfigured}
        hasRegisteredUsers={hasRegisteredUsers}
        onAuthenticated={(u) => {
          setAuthUser(u);
          setBootstrapRequired(false);
          setHasRegisteredUsers(true);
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
        {viewRole === 'ADMIN' && (
          <div className="nav-filter-box">
            <Search size={14} />
            <input
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Filter 12 domains & modules..."
              aria-label="Filter navigation modules"
            />
          </div>
        )}
        <div className="nav-scroll">
          {(viewRole === 'ADMIN' ? nav : userNav).map((group) => {
            const q = navSearch.trim().toLowerCase();
            const visibleItems = q
              ? group.items.filter(
                  (i) =>
                    i.label.toLowerCase().includes(q) ||
                    group.label.toLowerCase().includes(q)
                )
              : group.items;
            if (q && visibleItems.length === 0) return null;
            const hasActive = group.items.some((i) => i.key === active);
            const isCollapsed = !q && collapsedGroups[group.label] && !hasActive;
            return (
              <section className="nav-group" key={group.label}>
                <button
                  type="button"
                  className={`nav-group-btn ${hasActive ? 'active-group' : ''}`}
                  onClick={() =>
                    setCollapsedGroups((prev) => ({
                      ...prev,
                      [group.label]: !prev[group.label],
                    }))
                  }
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    size={13}
                    style={{
                      transform: isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
                      transition: 'transform 0.15s',
                    }}
                  />
                </button>
                {!isCollapsed &&
                  visibleItems.map((item) => (
                    <button
                      key={item.key}
                      className={`nav-item ${active === item.key ? 'active' : ''}`}
                      onClick={() => {
                        setActive(item.key);
                        setMobile(false);
                      }}
                    >
                      <item.icon size={17} />
                      <span>{item.label}</span>
                      {item.key === 'APPROVALS' && <em>{pendingApprovalsBadge}</em>}
                    </button>
                  ))}
              </section>
            );
          })}
        </div>
        <div className="sidebar-bottom">
          <div className="secure-note">
            <LockKeyhole size={15} />
            <span>
              {authUser.mfaVerified
                ? 'MFA Verified Session'
                : authUser.mfaEnabled
                ? 'MFA Re-Auth Required'
                : 'MFA Setup Required'}
            </span>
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
              <span>{authUser.mfaVerified ? 'MFA Verified' : 'Enroll MFA'}</span>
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
                <button className="btn-primary" onClick={openContextCreate}>
                  <Plus size={17} /> {viewRole === 'ADMIN' ? `Create record (${activeTaskSchema.taskLabel})` : 'Submit request'}
                </button>
              )}
            </div>
          </div>

          {taskSuccessNotice && (
            <div className="notice" style={{ justifyContent: 'space-between', borderColor: 'rgba(16, 185, 129, 0.45)', background: 'rgba(16, 185, 129, 0.12)', color: '#a7f3d0' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle size={16} /> {taskSuccessNotice}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setTaskSuccessNotice('')}
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {error && (
            <div className="notice">
              <AlertOctagon size={16} />
              {error}
            </div>
          )}

          {!authUser.mfaVerified && active !== 'IDENTITY' && (
            <div className="notice" style={{ justifyContent: 'space-between' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <LockKeyhole size={16} />
                Critical banking modules (Changes, Evidence Vault, Audit Ledger, Backups) require an
                MFA-verified session.
              </span>
              <button
                type="button"
                className="btn-inline primary"
                onClick={() => setActive('IDENTITY')}
              >
                Enroll &amp; Verify TOTP MFA
              </button>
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
              onUserUpdated={(updated) => {
                setAuthUser(updated);
                loadWorkspaceData().catch(() => {});
              }}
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
          ) : active === 'EVIDENCE_VAULT' ? (
            <EvidenceVaultView authUser={authUser} />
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
          ) : (active === 'CIO_DASH' || active === 'CISO_DASH') && platformData ? (
            <ExecutiveIntelligenceSubViews
              mode={active as 'CIO_DASH' | 'CISO_DASH'}
              platform={platformData}
              dashData={dashData}
              enterpriseData={enterpriseData}
              onNavigate={setActive}
            />
          ) : active === 'SERVICE_CATALOG' && platformData ? (
            <ServiceCatalogView
              platform={platformData}
              onReload={loadWorkspaceData}
              onNavigate={setActive}
            />
          ) : active === 'SERVICE_REQUESTS' && platformData ? (
            <ServiceRequestsView
              platform={platformData}
              onReload={loadWorkspaceData}
              onNavigate={setActive}
            />
          ) : active === 'MAJOR_INCIDENTS' && platformData ? (
            <MajorIncidentsView
              platform={platformData}
              onReload={loadWorkspaceData}
              onNavigate={setActive}
            />
          ) : active === 'RELEASE_MGMT' && platformData ? (
            <ReleaseManagementView
              platform={platformData}
              onReload={loadWorkspaceData}
              onNavigate={setActive}
            />
          ) : active === 'IT_RISK_ASSESSMENT' && platformData ? (
            <ItRiskAssessmentView platform={platformData} onNavigate={setActive} />
          ) : active === 'POLICY_MGMT' && platformData ? (
            <PolicyManagementView
              platform={platformData}
              onReload={loadWorkspaceData}
              onNavigate={setActive}
            />
          ) : active === 'CONTROL_LIBRARY' && platformData ? (
            <ControlLibraryView
              platform={platformData}
              onReload={loadWorkspaceData}
              onNavigate={setActive}
            />
          ) : active === 'REG_CALENDAR' && platformData ? (
            <RegulatoryCalendarView
              platform={platformData}
              onReload={loadWorkspaceData}
              onNavigate={setActive}
            />
          ) : [
              'SIEM_MGMT',
              'SOAR_AUTOMATION',
              'THREAT_INTEL',
              'SEC_INVESTIGATIONS',
              'SECURITY_AWARENESS',
              'CMDB_GRAPH',
              'NETWORK_MGMT',
              'SERVER_MGMT',
              'DATABASE_MGMT',
              'SOFTWARE_LICENSES',
              'INFRA_MONITORING',
              'PENTEST_MGMT',
              'CONFIG_COMPLIANCE',
              'REMEDIATION_TRACKING',
              'EXPOSURE_MGMT',
              'ACCESS_GOVERNANCE',
              'PRIVILEGED_ACCESS',
              'MFA_MGMT',
              'SOD_MATRIX',
              'ACCESS_CERTIFICATION',
            ].includes(active) && platformData ? (
            <DomainCyberInfraVulnIamView
              viewKey={active}
              platform={platformData}
              enterpriseData={enterpriseData}
              authUser={authUser}
              onReload={loadWorkspaceData}
              onNavigate={setActive}
            />
          ) : [
              'BCP_MGMT',
              'DR_MGMT',
              'BIA_MGMT',
              'BACKUP_MGMT',
              'RESILIENCE_TESTING',
              'SERVICE_AVAILABILITY',
              'APP_SECURITY',
              'SECURE_SDLC',
              'CODE_SECURITY',
              'API_SECURITY',
              'RELEASE_GOVERNANCE',
              'CONFIG_BASELINES',
              'VENDOR_REGISTER',
              'VENDOR_DUE_DILIGENCE',
              'THIRD_PARTY_RISK',
              'CONTRACT_MGMT',
              'VENDOR_SLA',
              'EXTERNAL_CONNECTIVITY',
              'WORKFLOW_DESIGNER',
              'API_MANAGEMENT',
              'NOTIFICATION_CENTER',
              'SOAR_PLAYBOOKS',
              'SCHEDULED_JOBS',
              'KNOWLEDGE_BASE',
              'SOP_REPOSITORY',
              'REPORTS_ANALYTICS',
              'USER_MGMT',
              'SYSTEM_CONFIG',
              'AUDIT_TRAIL',
            ].includes(active) && platformData ? (
            <DomainResilienceDevVendorAutoKnowView
              viewKey={active}
              platform={platformData}
              enterpriseData={enterpriseData}
              authUser={authUser}
              onReload={loadWorkspaceData}
              onNavigate={setActive}
            />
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

          {records.some((r) => r.taskKey === active) && (
            <section className="panel" style={{ marginTop: 18 }}>
              <div className="panel-head">
                <div>
                  <h3>
                    <ClipboardCheck size={16} /> Service Task Records — {activeTaskSchema.taskLabel}
                  </h3>
                  <p>
                    Records created directly from this left-navbar task with mandatory governance steps verified
                  </p>
                </div>
                <span className="data-tag tabular-nums">
                  {records.filter((r) => r.taskKey === active).length} task record(s)
                </span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>KEY</th>
                      <th>TITLE</th>
                      <th>SERVICE / ASSET</th>
                      <th>MANDATORY STEPS VERIFIED</th>
                      <th>PRIORITY</th>
                      <th>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records
                      .filter((r) => r.taskKey === active)
                      .map((r) => (
                        <tr key={r.id}>
                          <td className="record-key">{r.recordKey}</td>
                          <td>
                            <b>{r.title}</b>
                            <small>{r.owner || 'Assigned Team'}</small>
                          </td>
                          <td>
                            {r.service || '—'}
                            <small>{r.affectedAsset || '—'}</small>
                          </td>
                          <td className="tabular-nums">
                            {Array.isArray(r.mandatorySteps) && r.mandatorySteps.length > 0
                              ? `${r.mandatorySteps.filter((s) => s.includes('VERIFIED')).length}/${r.mandatorySteps.length} stages staged`
                              : `Stage ${r.workflowStep || 1}`}
                          </td>
                          <td>
                            <span className={`priority ${r.priority.toLowerCase()}`}>
                              <i />
                              {r.priority}
                            </span>
                          </td>
                          <td>
                            <span className={`status-pill ${badge(r.status).replaceAll(' ', '_')}`}>
                              {badge(r.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <footer>
            BITSCOM Enterprise <span>•</span> Internal banking system <span>•</span> v1.0.0
          </footer>
        </div>
      </main>

      <ServiceTaskRecordModal
        open={modal}
        activeNavKey={active}
        overrideRecordType={overrideCreateType}
        requesterEmail={authUser.email}
        onClose={() => {
          setModal(false);
          setOverrideCreateType(null);
        }}
        onCreated={async (res) => {
          setModal(false);
          setOverrideCreateType(null);
          setTaskSuccessNotice(
            `Created ${res.record.recordKey} (${res.taskLabel}) with all ${res.mandatoryStepsCount} mandatory gates verified and logged to audit ledger.`
          );
          await loadWorkspaceData();
        }}
      />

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
