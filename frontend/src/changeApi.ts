import { authHeaders } from './auth';

const API = (import.meta.env.VITE_API_BASE || '') + '/api/v1/changes';

export type ChangeType =
  | 'STANDARD'
  | 'NORMAL'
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
  | 'ASSESSMENT'
  | 'PENDING_APPROVAL'
  | 'REJECTED'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'IMPLEMENTING'
  | 'IMPLEMENTED'
  | 'VERIFYING'
  | 'COMPLETED'
  | 'FAILED'
  | 'ROLLED_BACK'
  | 'CANCELLED';

export type ChangeRequest = {
  id: string;
  changeKey: string;
  title: string;
  description: string;
  changeType: ChangeType;
  status: ChangeStatus;
  priority: string;
  businessService?: string;
  affectedSystem?: string;
  affectedAssets?: string;
  requester: string;
  implementer?: string;
  businessOwner?: string;
  technicalOwner?: string;
  businessJustification?: string;
  implementationPlan?: string;
  testPlan?: string;
  testEvidenceRef?: string;
  rollbackPlan?: string;
  backupVerified: boolean;
  securityImpact?: string;
  businessImpact?: string;
  riskScore?: number;
  plannedStart?: string;
  plannedEnd?: string;
  actualStart?: string;
  actualEnd?: string;
  implementationResult?: string;
  postReview?: string;
  retrospectiveFindings?: string;
  linkedFailureIncident?: string;
  createdAt: string;
  updatedAt: string;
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
export const getChange = (id: string) => call<ChangeRequest>(`/${id}`);
export const createChange = (data: Partial<ChangeRequest>) =>
  call<ChangeRequest>('', { method: 'POST', body: JSON.stringify(data) });
export const submitChange = (id: string) => call<ChangeRequest>(`/${id}/submit`, { method: 'POST' });
export const assessChange = (
  id: string,
  data: { riskScore: number; securityImpact: string; businessImpact: string }
) => call<ChangeRequest>(`/${id}/assess`, { method: 'POST', body: JSON.stringify(data) });
export const decideChange = (
  id: string,
  data: { stage: string; decision: 'APPROVE' | 'REJECT'; comments: string }
) => call<ChangeRequest>(`/${id}/decisions`, { method: 'POST', body: JSON.stringify(data) });
export const scheduleChange = (
  id: string,
  data: { start: string; end: string; blackoutOverrideReason?: string }
) => call<ChangeRequest>(`/${id}/schedule`, { method: 'POST', body: JSON.stringify(data) });
export const startChange = (id: string) => call<ChangeRequest>(`/${id}/start`, { method: 'POST' });
export const recordImplementation = (id: string, data: { result: string; postReview?: string }) =>
  call<ChangeRequest>(`/${id}/implementation`, { method: 'POST', body: JSON.stringify(data) });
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
export const closeChange = (
  id: string,
  data: { result: string; postReview: string; retrospectiveFindings?: string }
) => call<ChangeRequest>(`/${id}/close`, { method: 'POST', body: JSON.stringify(data) });
