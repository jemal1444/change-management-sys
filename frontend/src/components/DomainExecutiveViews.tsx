import { useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  Building2,
  Coins,
  Cpu,
  Globe,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardCategoriesData } from '../api';
import { EnterpriseOverviewData } from '../enterpriseApi';
import { PlatformStateData } from '../platformApi';
import { AiIntelligenceBanner } from './AiIntelligencePanel';

const DARK_TOOLTIP = {
  backgroundColor: '#0d1523',
  borderRadius: 8,
  border: '1px solid #24354e',
  fontSize: 12,
  color: '#e2e8f0',
};

type ExecSubDash =
  | 'BOARD_RISK'
  | 'CIO_CTO'
  | 'CISO_POSTURE'
  | 'IT_OPS'
  | 'INFRA_HEALTH'
  | 'COMPLIANCE_READINESS'
  | 'SERVICE_AVAILABILITY'
  | 'THIRD_PARTY_RISK'
  | 'IT_FINANCIAL'
  | 'AI_INSIGHTS';

const EXEC_DASH_TABS: { key: ExecSubDash; label: string }[] = [
  { key: 'BOARD_RISK', label: '1. Board Risk & Tech' },
  { key: 'CIO_CTO', label: '2. CIO / CTO Performance' },
  { key: 'CISO_POSTURE', label: '3. CISO Security Posture' },
  { key: 'IT_OPS', label: '4. IT Operations' },
  { key: 'INFRA_HEALTH', label: '5. Infrastructure Health' },
  { key: 'COMPLIANCE_READINESS', label: '6. Compliance Readiness' },
  { key: 'SERVICE_AVAILABILITY', label: '7. Business Services' },
  { key: 'THIRD_PARTY_RISK', label: '8. Third-Party Risk' },
  { key: 'IT_FINANCIAL', label: '9. IT Financial & Budget' },
  { key: 'AI_INSIGHTS', label: '10. AI Executive Insights' },
];

export function ExecutiveIntelligenceSubViews({
  mode,
  platform,
  dashData,
  enterpriseData,
  onNavigate,
}: {
  mode: 'CIO_DASH' | 'CISO_DASH';
  platform: PlatformStateData;
  dashData: DashboardCategoriesData | null;
  enterpriseData: EnterpriseOverviewData | null;
  onNavigate: (view: string) => void;
}) {
  const [subDash, setSubDash] = useState<ExecSubDash>(
    mode === 'CIO_DASH' ? 'CIO_CTO' : 'CISO_POSTURE'
  );
  const k = platform.executiveKpis;

  const coreKpiCards = [
    { label: 'Overall IT Risk Exposure', value: `${k.overallRiskExposure}/100`, target: 'RISK_DASH', sub: 'Weighted inherent vs residual' },
    { label: 'Critical Service Availability', value: `${k.criticalServiceAvailability}%`, target: 'INFRA_MONITORING', sub: 'Tier-0 CBS, Mobile, SWIFT' },
    { label: 'Open Critical Vulnerabilities', value: String(k.openCriticalVulns), target: 'VULNERABILITIES', sub: 'CVSS >= 8.5 unclosed' },
    { label: 'Incident MTTR', value: `${k.incidentMttrMinutes}m`, target: 'INCIDENT', sub: 'Mean time to restore' },
    { label: 'Change Failure %', value: `${k.changeFailurePct}%`, target: 'CHANGE_DASH', sub: 'Failed / rolled back vs total' },
    { label: 'SLA Compliance', value: `${k.slaCompliancePct}%`, target: 'SLA', sub: 'Within operational target' },
    { label: 'Patch Compliance', value: `${k.patchCompliancePct}%`, target: 'PATCH', sub: 'Server, DB & Edge rings' },
    { label: 'Audit Findings Closure', value: `${k.auditClosurePct}%`, target: 'AUDIT', sub: 'Verified CAPA closure' },
    { label: 'DR Readiness', value: `${k.drReadinessPct}%`, target: 'CMDB_GRAPH', sub: 'Verified RTO / RPO dependencies' },
    { label: 'Control Effectiveness', value: `${k.controlEffectivenessPct}%`, target: 'CONTROL_LIBRARY', sub: 'Automated & RCSA testing' },
  ];

  const budgetChartData = platform.softwareLicenses.map((l) => ({
    name: l.vendor.split(' ')[0],
    budget: Math.round(l.annualBudgetUsd / 1000),
    spend: Math.round(l.actualSpendUsd / 1000),
  }));

  return (
    <div className="cat-stack">
      <AiIntelligenceBanner
        domain={mode === 'CIO_DASH' ? 'IT Service Management' : 'Executive Command'}
        insights={platform.aiInsights}
        onNavigate={onNavigate}
      />

      {/* 10 Key Executive Intelligence Metrics */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <TrendingUp size={16} /> 10 Key Enterprise Executive Metrics
            </h3>
            <p>Live synthesized posture across technology operations, risk, resilience, and compliance</p>
          </div>
          <span className="data-tag">{mode === 'CIO_DASH' ? 'CIO / CTO VIEW' : 'CISO BOARD VIEW'}</span>
        </div>
        <div className="exec-10-grid">
          {coreKpiCards.map((c) => (
            <button
              type="button"
              key={c.label}
              className="exec-10-card"
              onClick={() => onNavigate(c.target)}
            >
              <small>{c.label}</small>
              <strong className="tabular-nums">{c.value}</strong>
              <span>{c.sub}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 10 Executive Sub-Dashboards Switcher */}
      <div className="dash-category-bar" role="tablist" aria-label="10 Executive Dashboards">
        {EXEC_DASH_TABS.map((t) => (
          <button
            type="button"
            key={t.key}
            className={subDash === t.key ? 'active' : ''}
            onClick={() => setSubDash(t.key)}
          >
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {subDash === 'BOARD_RISK' && (
        <div className="admin-grid second-row">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3><ShieldAlert size={16} /> Board Risk &amp; Technology Posture</h3>
                <p>RCSA residual exposure vs board risk appetite thresholds</p>
              </div>
              <button type="button" className="text-btn" onClick={() => onNavigate('IT_RISK_ASSESSMENT')}>
                RCSA View <ArrowUpRight size={14} />
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>DOMAIN</th>
                    <th>INHERENT</th>
                    <th>CONTROL %</th>
                    <th>RESIDUAL</th>
                    <th>APPETITE</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {platform.rcsaAssessments.map((r) => (
                    <tr key={r.id}>
                      <td><b>{r.domain}</b><small>{r.owner}</small></td>
                      <td className="tabular-nums">{r.inherentScore}</td>
                      <td className="tabular-nums">{r.controlEffectiveness}%</td>
                      <td className="tabular-nums"><b>{r.residualScore}</b></td>
                      <td className="tabular-nums">{r.appetiteThreshold}</td>
                      <td>
                        <span className={`status-pill ${r.status === 'ABOVE_APPETITE' ? 'open' : 'approved'}`}>
                          {r.status.replaceAll('_', ' ').toLowerCase()}
                        </span>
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
                <h3><ShieldCheck size={16} /> Security &amp; Resilience Governance Summary</h3>
                <p>Active regulatory frameworks &amp; major exceptions</p>
              </div>
            </div>
            <div className="compact-list">
              {platform.regulatoryFrameworks.slice(0, 6).map((fw) => (
                <button type="button" key={fw.id} className="compact-row" onClick={() => onNavigate('COMPLIANCE')}>
                  <div className="compact-main">
                    <b>{fw.name}</b>
                    <span className="cat-meta-text">{fw.scope} · Maturity {fw.maturity}/5</span>
                  </div>
                  <strong className="tabular-nums">{Math.round((fw.passedControls / fw.totalControls) * 100)}%</strong>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {(subDash === 'CIO_CTO' || subDash === 'IT_OPS') && (
        <div className="admin-grid second-row">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3><Activity size={16} /> CIO/CTO Delivery &amp; Operations Performance</h3>
                <p>Release pipeline, service request fulfillment, and incident MTTR</p>
              </div>
              <button type="button" className="text-btn" onClick={() => onNavigate('RELEASE_MGMT')}>
                Releases <ArrowUpRight size={14} />
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>RELEASE</th><th>SERVICE</th><th>SECURITY GATE</th><th>STATUS</th></tr>
                </thead>
                <tbody>
                  {platform.releases.map((rel) => (
                    <tr key={rel.id}>
                      <td><b className="record-key">{rel.version}</b><small>{rel.changeKey}</small></td>
                      <td>{rel.service}</td>
                      <td>{rel.securityGate} ({rel.sastScore})</td>
                      <td><span className="status-pill in_progress">{rel.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3><Cpu size={16} /> Service Catalog &amp; Work Order Velocity</h3>
                <p>{platform.serviceRequests.length} active catalog requests across IT operations</p>
              </div>
              <button type="button" className="text-btn" onClick={() => onNavigate('SERVICE_REQUESTS')}>
                Service Desk <ArrowUpRight size={14} />
              </button>
            </div>
            <div className="compact-list">
              {platform.serviceRequests.map((sr) => (
                <div className="compact-row static" key={sr.id}>
                  <div className="compact-main">
                    <div className="compact-title-line">
                      <span className="record-key">{sr.id}</span>
                      <b>{sr.title}</b>
                    </div>
                    <span className="cat-meta-text">{sr.assignedTeam} · {sr.workOrderKey}</span>
                  </div>
                  <span className="status-pill in_progress">{sr.status.replaceAll('_', ' ').toLowerCase()}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subDash === 'CISO_POSTURE' && (
        <div className="admin-grid second-row">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3><ShieldCheck size={16} /> CISO Security Posture &amp; Control Matrix</h3>
                <p>Prioritized vulnerabilities, SIEM ingestion, and SOC MTTD ({dashData?.soc.mttdMinutes ?? 5}m)</p>
              </div>
              <button type="button" className="text-btn" onClick={() => onNavigate('SECURITY_OPS')}>
                SOC View <ArrowUpRight size={14} />
              </button>
            </div>
            <div className="compact-list">
              {platform.aiInsights.prioritizedVulnerabilities.map((v) => (
                <button type="button" className="compact-row" key={v.id} onClick={() => onNavigate('VULNERABILITIES')}>
                  <div className="compact-main">
                    <div className="compact-title-line">
                      <span className="record-key">{v.cve}</span>
                      <b>{v.asset} ({v.service})</b>
                    </div>
                    <span className="cat-meta-text">{v.recommendedAction}</span>
                  </div>
                  <strong className="tabular-nums">Score {v.compositeScore}</strong>
                </button>
              ))}
            </div>
          </section>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3><Building2 size={16} /> Privileged Access &amp; Threat Defense</h3>
                <p>Vaulted PAM rotation, threat indicators &amp; security awareness compliance</p>
              </div>
              <button type="button" className="text-btn" onClick={() => onNavigate('PRIVILEGED_ACCESS')}>
                PAM Vault <ArrowUpRight size={14} />
              </button>
            </div>
            <div className="compact-list">
              {platform.threatIntel.map((t) => (
                <div className="compact-row static" key={t.id}>
                  <div className="compact-main">
                    <b>{t.indicator}</b>
                    <span className="cat-meta-text">{t.category} · {t.targetService}</span>
                  </div>
                  <span className="status-pill approved">{t.actionStatus.replaceAll('_', ' ').toLowerCase()}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subDash === 'INFRA_HEALTH' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3><Cpu size={16} /> Infrastructure Health Telemetry</h3><p>Live Tier-0 compute, DB, network &amp; storage metrics</p></div>
            <button type="button" className="text-btn" onClick={() => onNavigate('INFRA_MONITORING')}>Full Telemetry <ArrowUpRight size={14} /></button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>NODE</th><th>ROLE</th><th>CPU</th><th>MEMORY</th><th>STORAGE</th><th>LATENCY</th><th>AVAILABILITY</th></tr></thead>
              <tbody>
                {platform.infraTelemetry.map((n) => (
                  <tr key={n.id}>
                    <td><b>{n.node}</b></td>
                    <td>{n.role}</td>
                    <td className="tabular-nums">{n.cpuPct}%</td>
                    <td className="tabular-nums">{n.memPct}%</td>
                    <td className="tabular-nums">{n.storagePct}%</td>
                    <td className="tabular-nums">{n.latencyMs}ms</td>
                    <td className="tabular-nums">{n.availabilityPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subDash === 'COMPLIANCE_READINESS' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3><ShieldCheck size={16} /> 11-Framework Compliance Readiness</h3><p>Cross-mapped controls across NBE, INSA, SWIFT CSP, ISO 27001, PCI-DSS &amp; NIST</p></div>
            <button type="button" className="text-btn" onClick={() => onNavigate('CONTROL_LIBRARY')}>Control Library <ArrowUpRight size={14} /></button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>FRAMEWORK</th><th>SCOPE</th><th>CONTROLS</th><th>MATURITY</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.regulatoryFrameworks.map((f) => (
                  <tr key={f.id}>
                    <td><b>{f.name}</b></td>
                    <td>{f.scope}</td>
                    <td className="tabular-nums">{f.passedControls}/{f.totalControls}</td>
                    <td className="tabular-nums">{f.maturity} / 5.0</td>
                    <td><span className={`status-pill ${f.status === 'COMPLIANT' ? 'approved' : 'pending_approval'}`}>{f.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subDash === 'SERVICE_AVAILABILITY' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3><Globe size={16} /> Business Service Availability</h3><p>Real-time banking channel uptime &amp; dependency health</p></div>
            <button type="button" className="text-btn" onClick={() => onNavigate('CMDB_GRAPH')}>Dependency Map <ArrowUpRight size={14} /></button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>BUSINESS SERVICE</th><th>TIER</th><th>OWNER</th><th>AVAILABILITY</th><th>DEPENDENCIES</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.businessServices.map((s) => (
                  <tr key={s.id}>
                    <td><b>{s.name}</b></td>
                    <td>{s.tier}</td>
                    <td>{s.owner}</td>
                    <td className="tabular-nums"><b>{s.availabilityPct}%</b></td>
                    <td>{s.dependencies.join(' -> ')}</td>
                    <td><span className={`status-pill ${s.status === 'HEALTHY' ? 'approved' : 'pending_approval'}`}>{s.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subDash === 'THIRD_PARTY_RISK' && (
        <section className="panel">
          <div className="panel-head">
            <div><h3><Building2 size={16} /> Third-Party &amp; Vendor Risk Dashboard</h3><p>Supplier SLA compliance, due diligence &amp; external IPsec connectivity</p></div>
            <button type="button" className="text-btn" onClick={() => onNavigate('VENDOR_REGISTER')}>Vendor Register <ArrowUpRight size={14} /></button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>VENDOR</th><th>CATEGORY</th><th>RISK</th><th>DUE DILIGENCE</th><th>SLA ACTUAL / TARGET</th><th>STATUS</th></tr></thead>
              <tbody>
                {platform.vendors.map((v) => (
                  <tr key={v.id}>
                    <td><b>{v.name}</b><small>{v.connectivity}</small></td>
                    <td>{v.category}</td>
                    <td><span className={`priority ${v.riskRating.toLowerCase()}`}><i />{v.riskRating}</span></td>
                    <td>{v.dueDiligence}</td>
                    <td className="tabular-nums">{v.actualSlaPct}% / {v.slaTargetPct}%</td>
                    <td><span className="status-pill in_progress">{v.status.replaceAll('_', ' ').toLowerCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subDash === 'IT_FINANCIAL' && (
        <div className="admin-grid second-row">
          <section className="panel">
            <div className="panel-head">
              <div>
                <h3><Coins size={16} /> IT Financial &amp; License Budget ($K)</h3>
                <p className="tabular-nums">
                  Allocated ${(k.totalBudgetUsd / 1000).toFixed(1)}k · Actual ${(k.totalSpendUsd / 1000).toFixed(1)}k · Utilization {Math.round((k.totalSpendUsd / Math.max(1, k.totalBudgetUsd)) * 100)}%
                </p>
              </div>
              <button type="button" className="text-btn" onClick={() => onNavigate('SOFTWARE_LICENSES')}>License Register <ArrowUpRight size={14} /></button>
            </div>
            <div className="chart-box">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={budgetChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#182436" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#6e829e' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={DARK_TOOLTIP} />
                  <Bar dataKey="budget" name="Budget ($K)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="spend" name="Actual Spend ($K)" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="panel">
            <div className="panel-head">
              <div><h3>Vendor &amp; Contract Commitments</h3><p>Annual maintenance contracts &amp; EOL alerts</p></div>
            </div>
            <div className="compact-list">
              {platform.vendors.map((v) => (
                <div className="compact-row static" key={v.id}>
                  <div className="compact-main"><b>{v.name}</b><span className="cat-meta-text">Renews {v.renewalDate}</span></div>
                  <strong className="tabular-nums">${(v.contractValueUsd / 1000).toFixed(0)}k / yr</strong>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {subDash === 'AI_INSIGHTS' && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3><BrainCircuit size={16} /> AI-Powered Enterprise Insights (All 12 Domains)</h3>
              <p>{platform.aiInsights.modelMode} · Privileged actions enforce human authorization</p>
            </div>
          </div>
          <div className="suite-grid">
            {platform.aiInsights.analysts.map((item) => (
              <div className="suite-card" key={item.capability}>
                <div className="suite-card-top">
                  <strong>{item.capability}</strong>
                  <span className="status-pill approved">{item.humanAuthRequired ? 'HUMAN GATE' : 'ADVISORY'}</span>
                </div>
                <b>{item.domain}</b>
                <p>{item.summary}</p>
                <div className="suite-card-foot">
                  <small>Action: {item.recommendation}</small>
                  <button type="button" className="text-btn" onClick={() => onNavigate(item.targetView)}>
                    Open {item.domain} <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
