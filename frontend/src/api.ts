import { authHeaders } from './auth';

export type RecordType = 'CHANGE' | 'RISK' | 'INCIDENT' | 'PATCH' | 'TICKET' | 'ASSET';

export type WorkRecord = {
  id: number;
  recordKey: string;
  type: RecordType;
  title: string;
  description?: string;
  status: string;
  priority: string;
  service?: string;
  affectedAsset?: string;
  owner?: string;
  requester?: string;
  createdAt: string;
  updatedAt: string;
  dueDate?: string;
  likelihood?: number;
  impact?: number;
  treatmentStrategy?: string;
  treatmentProgress?: number;
  mttdMinutes?: number;
  mttrMinutes?: number;
  slaTargetMinutes?: number;
  shiftWindow?: string;
  dayKey?: string;
  cveRef?: string;
  rolloutRing?: string;
  compliancePct?: number;
  backupVerified?: boolean;
  category?: string;
  taskKey?: string | null;
  taskDomain?: string | null;
  mandatorySteps?: string[];
  taskMetadata?: Record<string, string | number | boolean> | null;
  workflowStep?: number;
  isOverdue?: boolean;
  daysOverdue?: number;
};

export type Page<T> = {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
};

export type ComplianceFramework = {
  id: string;
  name: string;
  scope: string;
  passedControls: number;
  totalControls: number;
  readinessPct: number;
  nextAudit: string;
  status: string;
};

export type SocAlert = {
  id: string;
  rule: string;
  source: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  asset: string;
  service: string;
  status: 'UNACKNOWLEDGED' | 'INVESTIGATING' | 'CONTAINED' | 'DISMISSED';
  mttdMinutes: number;
  detectedAt: string;
  workflowStep?: number;
};

export type CabApproval = {
  id: string;
  stage: string;
  approver: string;
  approverRole?: string;
  decision: string;
  comments: string;
  conditions?: string;
  decidedAt: string;
};

export type ChangeRiskMatrixResult = {
  factors: {
    systemTier: number;
    serviceOutage: number;
    rollbackComplexity: number;
    securityDataScope: number;
  };
  score: number;
  level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  routingTier: string;
  routingSummary: string;
  requiredApprovers: string[];
  cabQuorum: number;
  requiresFullCab: boolean;
  requiresDrStandby: boolean;
  escalationRules?: string[];
};

export type ChangeAffectedAssetItem = {
  assetId: string;
  assetName: string;
  environment: string;
  ipHostname: string;
  criticalityTier: string;
};

export type ChangePirRecord = {
  outcome: 'COMPLETED_AS_PLANNED' | 'COMPLETED_WITH_DEVIATION' | 'ROLLED_BACK' | 'FAILED';
  startedOnTime: boolean;
  endedWithinWindow: boolean;
  appHealthPassed: boolean;
  coreReconciliation: 'YES' | 'NO' | 'NA';
  siemLogsNormal: boolean;
  assessmentAnswers?: Record<string, boolean>;
  cmdbUpdated?: boolean;
  rootCauseSummary: string;
  correctiveActions: string;
  incidentId?: string;
  signOffs: {
    changeManager: string;
    infoSecRep: string;
    systemOwner: string;
  };
  completedBy?: string;
  completedAt?: string;
};

export type CabChangeItem = {
  id: string;
  changeKey: string;
  title: string;
  description: string;
  changeType: string;
  changeCategory?: string;
  status: string;
  priority: string;
  businessService?: string;
  affectedSystem?: string;
  affectedAssets?: string;
  affectedAssetsList?: ChangeAffectedAssetItem[];
  requester: string;
  implementer?: string;
  currentStateDesc?: string;
  proposedStateDesc?: string;
  expectedDowntimeMinutes?: number;
  dependencies?: string;
  inherentRisk?: string;
  residualRisk?: string;
  riskScore?: number;
  riskLevel?: string;
  riskMatrix?: ChangeRiskMatrixResult | null;
  backupVerified: boolean;
  backupSnapshotRef?: string;
  backoutTriggerTime?: string;
  rollbackDuration?: string;
  uatSignoffRef?: string;
  securityClearanceId?: string;
  postChangeValidation?: string;
  regulatoryFlag?: boolean;
  regulatoryScope?: string;
  freezeChecked?: boolean;
  freezeStatus?: string;
  drStandbyConfirmed?: boolean;
  goNoGoStatus?: string;
  goNoGoChecklist?: Record<string, boolean>;
  validationResult?: string | null;
  validatorId?: string | null;
  screeningDecision?: string | null;
  screeningNotes?: string | null;
  downtimeMinutes?: number;
  plannedStart?: string;
  plannedEnd?: string;
  implementationResult?: string;
  postReview?: string;
  retrospectiveFindings?: string;
  linkedFailureIncident?: string;
  pir?: ChangePirRecord | null;
  approvals?: CabApproval[];
  nextStage?: string;
  workflowStep?: number;
};

export type RiskHeatmapCell = {
  likelihood: number;
  impact: number;
  score: number;
  band: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  count: number;
  riskKeys: string[];
};

export type DashboardCategoriesData = {
  executive: {
    postureScore: number;
    compliancePct: number;
    passedControls: number;
    totalControls: number;
    majorRisksCount: number;
    activeIncidentsCount: number;
    criticalIncidentsCount: number;
    frameworks: ComplianceFramework[];
    majorRisks: WorkRecord[];
    priorityIncidents: WorkRecord[];
    postureTrend: { month: string; posture: number; compliance: number; openRisks: number }[];
  };
  soc: {
    openAlertsCount: number;
    totalAlertsCount: number;
    activeIncidentsCount: number;
    criticalHighIncidentsCount: number;
    mttdMinutes: number;
    mttrMinutes: number;
    slaCompliancePct: number;
    severityBreakdown: { severity: string; alerts: number; incidents: number }[];
    timeBuckets7d?: { dayKey: string; short: string; label: string; isToday: boolean }[];
    shiftWindows?: { key: string; label: string; short: string; context: string }[];
    responseTrend: { day: string; dayKey?: string; critical: number; high: number; medium: number; mttr: number }[];
    alerts: SocAlert[];
    incidents: WorkRecord[];
  };
  change: {
    cabPendingCount: number;
    upcomingCount: number;
    failedCount: number;
    changeSuccessRate: number;
    cabQueue: CabChangeItem[];
    upcomingChanges: CabChangeItem[];
    failedChanges: CabChangeItem[];
  };
  risk: {
    totalActiveRisks: number;
    criticalHighCount: number;
    overdueCount: number;
    avgTreatmentProgress: number;
    heatmap: RiskHeatmapCell[];
    treatmentByStrategy: { strategy: string; count: number; progressPct: number }[];
    overdueRisks: WorkRecord[];
    risks: WorkRecord[];
  };
};

const API = (import.meta.env.VITE_API_BASE || '') + '/api/v1';

export async function getRecords(type?: RecordType, search = ''): Promise<Page<WorkRecord>> {
  const q = new URLSearchParams({ page: '0', size: '50', sort: 'createdAt,desc' });
  if (type) q.set('type', type);
  if (search) q.set('search', search);
  const r = await fetch(`${API}/records?${q}`, { headers: await authHeaders() });
  if (!r.ok) throw new Error(`API error ${r.status}`);
  return r.json();
}

export async function createRecord(data: Partial<WorkRecord>): Promise<WorkRecord> {
  const r = await fetch(`${API}/records`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw new Error(`Unable to create record (${r.status})`);
  return r.json();
}

export async function getSummary() {
  const r = await fetch(`${API}/dashboard/summary`, { headers: await authHeaders() });
  if (!r.ok) throw new Error('Dashboard API unavailable');
  return r.json();
}

export async function getDashboardCategories(): Promise<DashboardCategoriesData> {
  const r = await fetch(`${API}/dashboards/categories`, { headers: await authHeaders() });
  if (!r.ok) throw new Error(`Dashboard categories unavailable (${r.status})`);
  return r.json();
}

export async function actOnSocAlert(
  id: string,
  action: 'ACKNOWLEDGE' | 'CONTAIN' | 'ESCALATE'
): Promise<SocAlert> {
  const r = await fetch(`${API}/soc/alerts/${encodeURIComponent(id)}/action`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ action }),
  });
  if (!r.ok) throw new Error(`SOC alert action failed (${r.status})`);
  return r.json();
}

export async function updateRiskTreatment(id: number, progress: number): Promise<WorkRecord> {
  const r = await fetch(`${API}/risks/${id}/treatment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ progress }),
  });
  if (!r.ok) throw new Error(`Risk treatment update failed (${r.status})`);
  return r.json();
}

export async function updateRecordStatus(
  record: WorkRecord,
  status: string
): Promise<WorkRecord> {
  const r = await fetch(`${API}/records/${record.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({
      type: record.type,
      title: record.title,
      status,
      priority: record.priority,
    }),
  });
  if (!r.ok) throw new Error(`Unable to update record (${r.status})`);
  return r.json();
}

