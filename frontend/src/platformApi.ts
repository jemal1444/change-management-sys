import { authHeaders } from './auth';

export type ExecutiveKpis = {
  overallRiskExposure: number;
  criticalServiceAvailability: number;
  openCriticalVulns: number;
  incidentMttrMinutes: number;
  changeFailurePct: number;
  slaCompliancePct: number;
  patchCompliancePct: number;
  auditClosurePct: number;
  drReadinessPct: number;
  controlEffectivenessPct: number;
  activeIncidentsCount: number;
  totalBudgetUsd: number;
  totalSpendUsd: number;
};

export type AiAnalystItem = {
  capability: string;
  domain: string;
  summary: string;
  recommendation: string;
  humanAuthRequired: boolean;
  authorizedRole: string;
  targetView: string;
};

export type AiInsightsPayload = {
  generatedAt: string;
  modelMode: string;
  kpis: ExecutiveKpis;
  analysts: AiAnalystItem[];
  prioritizedVulnerabilities: {
    id: string;
    cve: string;
    asset: string;
    service: string;
    compositeScore: number;
    recommendedAction: string;
    targetView: string;
  }[];
  slaForecast: {
    atRiskCount: number;
    expiringCerts: string[];
  };
};

export type PlatformStateData = {
  serviceCatalog: any[];
  serviceRequests: any[];
  majorIncidents: any[];
  events: any[];
  releases: any[];
  regulatoryFrameworks: any[];
  controlLibrary: any[];
  policies: any[];
  rcsaAssessments: any[];
  regulatoryCalendar: any[];
  siemSources: any[];
  threatIntel: any[];
  forensicCases: any[];
  awarenessCampaigns: any[];
  businessServices: any[];
  firewallPolicies: any[];
  endpoints: any[];
  databaseGovernance: any[];
  softwareLicenses: any[];
  infraTelemetry: any[];
  pentests: any[];
  configBaselines: any[];
  exposureSurface: any[];
  pamAccounts: any[];
  sodConflicts: any[];
  accessCertifications: any[];
  bcpPlans: any[];
  drRunbooks: any[];
  biaRecords: any[];
  resilienceTests: any[];
  appInventory: any[];
  codeSecurityFindings: any[];
  apiInventory: any[];
  vendors: any[];
  vendorRiskAuditLog?: VendorRiskAuditEntry[];
  vendorSlaMonitors?: VendorSlaMonitorItem[];
  vendorSlaDispatches?: VendorSlaDispatchReceipt[];
  knowledgeArticles: any[];
  systemSettings: {
    organizationName: string;
    slaCriticalMinutes: number;
    slaHighMinutes: number;
    enforceMfaAllRoles: boolean;
    blackoutStrictMode: boolean;
    aiHumanApprovalRequired: boolean;
    auditRetentionDays: number;
    siemForwardingActive: boolean;
  };
  executiveKpis: ExecutiveKpis;
  aiInsights: AiInsightsPayload;
  workersStatus: any;
};

export type VendorRiskAuditEntry = {
  id: string;
  seq: number;
  timestamp: string;
  eventType: 'RISK_CALCULATION' | 'THRESHOLD_OVERRIDE';
  actor: string;
  actorRole?: string;
  vendorName: string;
  inherentScore: number;
  residualScore: number;
  thresholdScore: number;
  previousThreshold?: number;
  tier: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  overrideReason: string;
  factorsSummary?: string;
  prevHash: string;
  entryHash: string;
};

export type VendorSlaMonitorItem = {
  vendorId: string;
  vendorName: string;
  tier: string;
  responseTimeMs: number;
  responseThresholdMs: number;
  uptimePct: number;
  targetSlaPct: number;
  breachStatus: 'COMPLIANT' | 'BREACHED';
  breachCount: number;
  lastCheckedAt: string;
  lastDispatchedAt: string | null;
  dispatchChannels: string[];
};

export type VendorSlaDispatchReceipt = {
  id: string;
  vendorId: string;
  vendorName: string;
  severity: 'CRITICAL' | 'HIGH';
  responseTimeMs: number;
  responseThresholdMs: number;
  uptimePct: number;
  triggerMode: 'AUTO_THRESHOLD_BREACH' | 'MANUAL_ESCALATION';
  channels: string[];
  actor: string;
  dispatchedAt: string;
  deliveryStatus: string;
  reason: string;
};

const BASE = (import.meta.env.VITE_API_BASE || '') + '/api/v1';

async function postJson<T = any>(path: string, body?: unknown, method: 'POST' | 'PUT' = 'POST'): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await r.text().catch(() => '');
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!r.ok) {
    throw new Error(parsed?.error || `Request failed (${r.status})`);
  }
  return parsed as T;
}

export async function getPlatformState(): Promise<PlatformStateData> {
  const r = await fetch(`${BASE}/platform/state`, { headers: await authHeaders() });
  if (!r.ok) throw new Error(`Platform API unavailable (${r.status})`);
  return r.json();
}

export async function runAiAnalyze(domain: string, question: string): Promise<{
  domain: string;
  analysis: string;
  humanAuthorizationNotice: string;
  generatedAt: string;
}> {
  return postJson('/ai/analyze', { domain, question });
}

export const submitServiceRequest = (payload: {
  catalogId: string;
  title?: string;
  priority?: string;
  businessService?: string;
}) => postJson('/platform/service-requests', payload);

export const advanceServiceRequest = (id: string) =>
  postJson(`/platform/service-requests/${encodeURIComponent(id)}/advance`);

export const promoteEventToIncident = (id: string) =>
  postJson(`/platform/events/${encodeURIComponent(id)}/promote`);

export const addWarRoomUpdate = (
  id: string,
  payload: { note?: string; completePir?: boolean; rootCause?: string; lessonsLearned?: string }
) => postJson(`/platform/major-incidents/${encodeURIComponent(id)}/war-room`, payload);

export const advanceRelease = (id: string) =>
  postJson(`/platform/releases/${encodeURIComponent(id)}/advance`);

export const testControl = (id: string) =>
  postJson(`/platform/controls/${encodeURIComponent(id)}/test`);

export const createPolicy = (payload: { title: string; owner?: string; frameworks?: string[] }) =>
  postJson('/platform/policies', payload);

export const advancePolicy = (id: string) =>
  postJson(`/platform/policies/${encodeURIComponent(id)}/advance`);

export const completeCalendarItem = (id: string) =>
  postJson(`/platform/calendar/${encodeURIComponent(id)}/complete`);

export const blockThreatIndicator = (id: string) =>
  postJson(`/platform/threat-intel/${encodeURIComponent(id)}/block`);

export const toggleIsolateEndpoint = (id: string) =>
  postJson(`/platform/endpoints/${encodeURIComponent(id)}/toggle-isolate`);

export const remediateConfigBaseline = (id: string) =>
  postJson(`/platform/baselines/${encodeURIComponent(id)}/remediate`);

export const rotatePamAccount = (id: string) =>
  postJson(`/platform/pam/${encodeURIComponent(id)}/rotate`);

export const certifyAccessCampaign = (id: string) =>
  postJson(`/platform/certifications/${encodeURIComponent(id)}/certify`);

export const createResilienceTest = (payload: {
  title: string;
  type?: string;
  rtoAchieved?: string;
}) => postJson('/platform/resilience-tests', payload);

export const markCodeFindingFixed = (id: string) =>
  postJson(`/platform/code-findings/${encodeURIComponent(id)}/fix`);

export const completeVendorReview = (id: string) =>
  postJson(`/platform/vendors/${encodeURIComponent(id)}/review`);

export const createKnowledgeArticle = (payload: {
  type: 'KB' | 'SOP';
  title: string;
  category: string;
  summary: string;
}) => postJson('/platform/knowledge', payload);

export const updateSystemSettings = (payload: Partial<PlatformStateData['systemSettings']>) =>
  postJson('/platform/settings', payload, 'PUT');

export const recordVendorRiskAudit = (payload: {
  eventType: 'RISK_CALCULATION' | 'THRESHOLD_OVERRIDE';
  vendorName: string;
  inherentScore: number;
  residualScore: number;
  thresholdScore: number;
  previousThreshold?: number;
  tier: string;
  overrideReason?: string;
  factorsSummary?: string;
}) => postJson<{ entry: VendorRiskAuditEntry; vendorRiskAuditLog: VendorRiskAuditEntry[] }>('/platform/vendors/risk-audit', payload);

export const dispatchVendorSlaBreach = (payload: {
  vendorId: string;
  vendorName: string;
  responseTimeMs: number;
  responseThresholdMs: number;
  uptimePct: number;
  targetSlaPct: number;
  channels?: string[];
  autoTriggered?: boolean;
  statusOnly?: boolean;
  reason?: string;
}) =>
  postJson<{
    receipt?: VendorSlaDispatchReceipt;
    monitor?: VendorSlaMonitorItem;
    vendorSlaMonitors: VendorSlaMonitorItem[];
    vendorSlaDispatches: VendorSlaDispatchReceipt[];
  }>('/platform/vendors/sla-breach-dispatch', payload);

