import { authHeaders } from './auth';
import type { ChangeAffectedAssetItem, ChangePirRecord, ChangeRiskMatrixResult } from './api';

const API = (import.meta.env.VITE_API_BASE || '') + '/api/v1/changes';

export type ChangeType =
  | 'STANDARD'
  | 'NORMAL'
  | 'EXPEDITED'
  | 'MAJOR'
  | 'EMERGENCY'
  | 'SECURITY'
  | 'INFRASTRUCTURE'
  | 'APPLICATION'
  | 'DATABASE'
  | 'NETWORK'
  | 'THIRD_PARTY'
  | 'CORE_BANKING'
  | 'DIGITAL_BANKING';

export type ChangeStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'INITIAL_REVIEW'
  | 'RETURNED'
  | 'ASSESSMENT'
  | 'PENDING_APPROVAL'
  | 'DEFERRED'
  | 'REJECTED'
  | 'APPROVED'
  | 'APPROVED_CONDITIONAL'
  | 'SCHEDULED'
  | 'READINESS_REVIEW'
  | 'READY_FOR_IMPL'
  | 'IMPLEMENTING'
  | 'IMPLEMENTED'
  | 'VERIFYING'
  | 'PIR_PENDING'
  | 'COMPLETED'
  | 'CLOSED'
  | 'FAILED'
  | 'ROLLED_BACK'
  | 'CANCELLED';

export type ChangeRiskMatrixFactors = {
  systemTier: number;
  serviceOutage: number;
  rollbackComplexity: number;
  securityDataScope: number;
};

export type ChangeRequest = {
  id: string;
  changeKey: string;
  title: string;
  description: string;
  changeType: ChangeType;
  changeCategory?: string;
  status: ChangeStatus;
  priority: string;
  businessService?: string;
  affectedSystem?: string;
  affectedAssets?: string;
  affectedAssetsList?: ChangeAffectedAssetItem[];
  requester: string;
  implementer?: string;
  businessOwner?: string;
  technicalOwner?: string;
  businessJustification?: string;
  implementationPlan?: string;
  testPlan?: string;
  testEvidenceRef?: string;
  uatSignoffRef?: string;
  securityClearanceId?: string;
  backupSnapshotRef?: string;
  rollbackPlan?: string;
  backoutTriggerTime?: string;
  rollbackDuration?: string;
  postChangeValidation?: string;
  backupVerified: boolean;
  regulatoryFlag?: boolean;
  regulatoryScope?: string;
  freezeChecked?: boolean;
  freezeStatus?: string;
  drStandbyConfirmed?: boolean;
  securityImpact?: string;
  businessImpact?: string;
  riskScore?: number;
  riskLevel?: string;
  riskMatrix?: ChangeRiskMatrixResult | null;
  plannedStart?: string;
  plannedEnd?: string;
  actualStart?: string;
  actualEnd?: string;
  downtimeMinutes?: number;
  implementationResult?: string;
  postReview?: string;
  retrospectiveFindings?: string;
  linkedFailureIncident?: string;
  pir?: ChangePirRecord | null;
  createdAt: string;
  updatedAt: string;
};

export type StandardChangeTemplate = {
  id: string;
  title: string;
  category: string;
  businessService: string;
  affectedSystem: string;
  affectedAssets: string;
  riskMatrix: ChangeRiskMatrixFactors;
  implementationPlan: string;
  rollbackPlan: string;
  postChangeValidation: string;
};

export type CabAgendaPack = {
  generatedAt: string;
  agendaDurationMinutes: number;
  sections: [
    {
      order: 1;
      title: string;
      durationMinutes: number;
      summary: {
        totalExecuted: number;
        successful: number;
        rolledBack: number;
        failed: number;
        unauthorizedCount: number;
        incidentLinkedCount: number;
      };
      items: {
        id: string;
        changeKey: string;
        title: string;
        status: string;
        riskScore?: number;
        downtimeMinutes: number;
        pirCompleted: boolean;
        incidentRef: string | null;
      }[];
    },
    {
      order: 2;
      title: string;
      durationMinutes: number;
      items: {
        id: string;
        changeKey: string;
        title: string;
        status: string;
        requester: string;
        implementer?: string;
        retrospectiveDone: boolean;
        pirCompleted: boolean;
        updatedAt: string;
      }[];
    },
    {
      order: 3;
      title: string;
      durationMinutes: number;
      items: {
        id: string;
        changeKey: string;
        title: string;
        changeCategory: string;
        riskScore?: number;
        riskLevel: string;
        status: string;
        uatSignoffRef: string;
        securityClearanceId: string;
        backupVerified: boolean;
        drStandbyConfirmed: boolean;
        backoutTriggerTime: string;
        requiredApprovers: string[];
      }[];
    },
    {
      order: 4;
      title: string;
      durationMinutes: number;
      items: {
        id: string;
        changeKey: string;
        title: string;
        affectedSystem?: string;
        plannedStart?: string;
        plannedEnd?: string;
        status: string;
        freezeStatus: string;
        conflictMessage: string;
      }[];
    },
    {
      order: 5;
      title: string;
      durationMinutes: number;
      items: (ChangeRequest & {
        nextStage?: string;
        cabVotesCount?: number;
        cabQuorumRequired?: number;
      })[];
    }
  ];
  standardCatalog: StandardChangeTemplate[];
};

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = {
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(await authHeaders()),
    ...(init.headers || {}),
  };
  const response = await fetch(`${API}${path}`, { ...init, headers });
  if (!response.ok) {
    const raw = await response.text().catch(() => '');
    let message = raw || `Change API failed (${response.status})`;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) message = parsed.error;
    } catch {
      // plain text error
    }
    throw new Error(message);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const listChanges = (q = '', page = 0, size = 20) =>
  call<{ content: ChangeRequest[]; totalElements: number; totalPages: number }>(
    `?${new URLSearchParams({ q, page: String(page), size: String(size) })}`
  );
export const getCabAgenda = () => call<CabAgendaPack>('/cab-agenda');
export const getChange = (id: string) => call<ChangeRequest>(`/${id}`);
export const createChange = (
  data: Partial<ChangeRequest> & { riskMatrix?: ChangeRiskMatrixFactors | ChangeRiskMatrixResult | null }
) => call<ChangeRequest>('', { method: 'POST', body: JSON.stringify(data) });
export const submitChange = (id: string) => call<ChangeRequest>(`/${id}/submit`, { method: 'POST' });
export const assessChange = (
  id: string,
  data: {
    riskScore?: number;
    riskMatrix?: ChangeRiskMatrixFactors;
    securityImpact: string;
    businessImpact: string;
    drStandbyConfirmed?: boolean;
  }
) => call<ChangeRequest>(`/${id}/assess`, { method: 'POST', body: JSON.stringify(data) });
export const decideChange = (
  id: string,
  data: {
    stage: string;
    decision: 'APPROVE' | 'APPROVE_CONDITIONAL' | 'DEFER' | 'REJECT';
    comments: string;
    conditions?: string;
  }
) => call<ChangeRequest>(`/${id}/decisions`, { method: 'POST', body: JSON.stringify(data) });
export const scheduleChange = (
  id: string,
  data: { start: string; end: string; blackoutOverrideReason?: string }
) => call<ChangeRequest>(`/${id}/schedule`, { method: 'POST', body: JSON.stringify(data) });
export const startChange = (id: string) => call<ChangeRequest>(`/${id}/start`, { method: 'POST' });
export const recordImplementation = (
  id: string,
  data: { result: string; postReview?: string; downtimeMinutes?: number }
) => call<ChangeRequest>(`/${id}/implementation`, { method: 'POST', body: JSON.stringify(data) });
export const failChange = (id: string, reason: string) =>
  call<{ change: ChangeRequest; linkedIncidentKey: string }>(`/${id}/fail`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
export const rollbackChange = (id: string, verificationNotes: string) =>
  call<ChangeRequest>(`/${id}/rollback`, {
    method: 'POST',
    body: JSON.stringify({ verificationNotes }),
  });
export type MasterCalendarConflict = {
  id: string;
  type:
    | 'CONCURRENT_CORE_BANKING'
    | 'SAME_ASSET_COLLISION'
    | 'SAME_SERVICE_OVERLAP'
    | 'SEPARATION_BUFFER'
    | 'FREEZE_COLLISION';
  severity: 'CRITICAL' | 'HIGH' | 'WARN';
  code: string;
  primaryChangeKey: string;
  primaryChangeId: string;
  secondaryChangeKey: string | null;
  secondaryChangeId: string | null;
  systemScope: string;
  windowStart: string;
  windowEnd: string;
  message: string;
};

export type MasterCalendarWindow = {
  id: string;
  changeKey: string;
  title: string;
  changeType: string;
  changeCategory: string;
  status: string;
  priority: string;
  businessService: string;
  affectedSystem: string;
  affectedAssets: string;
  requester: string;
  implementer: string;
  riskScore: number | null;
  riskLevel: string;
  plannedStart: string;
  plannedEnd: string;
  eatWindowLabel: string;
  isCoreBanking: boolean;
  freezeStatus: string;
  expectedDowntimeMinutes: number;
  goNoGoStatus: string;
  conflictCount: number;
  conflictCodes: string[];
};

export type MasterChangeCalendarData = {
  generatedAt: string;
  freezeWindows: {
    id: string;
    title: string;
    window: string;
    type?: string;
    scope: string;
    reason: string;
  }[];
  conflicts: MasterCalendarConflict[];
  windows: MasterCalendarWindow[];
  coreBankingTimeline: MasterCalendarWindow[];
  summary: {
    totalWindows: number;
    coreBankingWindows: number;
    activeConflicts: number;
    criticalConflicts: number;
    concurrentCoreConflicts: number;
    freezeWindowCount: number;
  };
};

export type CalendarWindowCheckResult = {
  clear: boolean;
  blocking: boolean;
  freeze: { code: string; message: string } | null;
  conflicts: MasterCalendarConflict[];
  message: string;
};

export const getMasterChangeCalendar = () => call<MasterChangeCalendarData>('/calendar');
export const checkCalendarWindow = (data: {
  plannedStart: string;
  plannedEnd: string;
  changeType?: string;
  changeCategory?: string;
  businessService?: string;
  affectedSystem?: string;
  changeId?: string | null;
}) => call<CalendarWindowCheckResult>('/calendar/check', { method: 'POST', body: JSON.stringify(data) });

export const screenChange = (
  id: string,
  data: { decision: 'ACCEPT' | 'RETURN' | 'RECLASSIFY' | 'REJECT'; notes?: string; reclassifiedType?: string }
) => call<ChangeRequest>(`/${id}/screen`, { method: 'POST', body: JSON.stringify(data) });

export const submitReadinessGate = (
  id: string,
  data: { decision: 'GO' | 'NO_GO' | 'DEFERRED'; checklist: Record<string, boolean>; notes?: string }
) => call<ChangeRequest>(`/${id}/readiness`, { method: 'POST', body: JSON.stringify(data) });

export const verifyChangeImplementation = (
  id: string,
  data: {
    outcome: 'PASSED' | 'PASSED_WITH_ISSUES' | 'FAILED' | 'ROLLBACK_REQUIRED';
    areas?: Record<string, boolean>;
    notes?: string;
    reconciliationRef?: string;
  }
) => call<ChangeRequest>(`/${id}/verify`, { method: 'POST', body: JSON.stringify(data) });

export const submitChangePir = (
  id: string,
  data: ChangePirRecord & { closeIfVerifying?: boolean }
) => call<ChangeRequest>(`/${id}/pir`, { method: 'POST', body: JSON.stringify(data) });
export const closeChange = (
  id: string,
  data: { result: string; postReview: string; retrospectiveFindings?: string; pir?: ChangePirRecord }
) => call<ChangeRequest>(`/${id}/close`, { method: 'POST', body: JSON.stringify(data) });
