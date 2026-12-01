import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Layers,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { EnterpriseOverviewData, ImplementationPhase } from './enterpriseApi';
import { calcPctDelta, TrendIndicator } from './TrendIndicator';

type PhaseGroup = 'ALL' | 'FOUNDATION' | 'CORE_OPS' | 'INTELLIGENCE' | 'LAUNCH';

export function RoadmapPhasesView({
  data,
  onNavigate,
  onToggleReadiness,
  busyId,
}: {
  data: EnterpriseOverviewData;
  onNavigate: (viewKey: string) => void;
  onToggleReadiness: (id: string) => void;
  busyId: string | null;
}) {
  const [group, setGroup] = useState<PhaseGroup>('ALL');
  const [selectedPhase, setSelectedPhase] = useState<ImplementationPhase>(data.phases[5] || data.phases[0]);

  const filteredPhases = useMemo(() => {
    return data.phases.filter((p) => {
      const n = Number(p.phase);
      if (group === 'FOUNDATION') return n >= 1 && n <= 5;
      if (group === 'CORE_OPS') return n >= 6 && n <= 10;
      if (group === 'INTELLIGENCE') return n >= 11 && n <= 14;
      if (group === 'LAUNCH') return n >= 15 && n <= 20;
      return true;
    });
  }, [data.phases, group]);

  const operationalCount = data.phases.filter(
    (p) => p.status === 'COMPLETED' || p.status === 'OPERATIONAL'
  ).length;

  return (
    <div className="cat-stack">
      <section className="insight-grid" aria-label="Implementation program metrics">
        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <Layers size={18} />
          </div>
          <div className="insight-label">Implementation scope</div>
          <div className="insight-value tabular-nums">{data.phases.length} phases</div>
          <TrendIndicator
            changePct={calcPctDelta(operationalCount, 14)}
            higherIsBetter={true}
            period="operational vs last sprint"
          />
          <div className="insight-detail tabular-nums">
            {operationalCount} completed or operational
          </div>
        </div>
        <div className="insight-card static-card">
          <div className="insight-icon green">
            <ClipboardCheck size={18} />
          </div>
          <div className="insight-label">Production readiness</div>
          <div className="insight-value tabular-nums">
            {data.readinessSummary.completed}/{data.readinessSummary.total}
          </div>
          <TrendIndicator
            changePct={calcPctDelta(data.readinessSummary.pct, 58)}
            higherIsBetter={true}
            period="vs last milestone"
          />
          <div className="insight-detail tabular-nums">
            {data.readinessSummary.pct}% release gates verified
          </div>
        </div>
        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <Workflow size={18} />
          </div>
          <div className="insight-label">Additional enterprise modules</div>
          <div className="insight-value tabular-nums">{data.enterpriseModules.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(data.enterpriseModules.length, 11)}
            higherIsBetter={true}
            period="vs last release"
          />
          <div className="insight-detail">PKI, Exceptions, Vendor Risk, BCP/DR</div>
        </div>
        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Active workstreams</div>
          <div className="insight-value tabular-nums">{data.deliverySchedule.length}</div>
          <TrendIndicator
            changePct={calcPctDelta(
              Math.round(
                data.deliverySchedule.reduce((s, w) => s + w.progressPct, 0) /
                  Math.max(1, data.deliverySchedule.length)
              ),
              71
            )}
            higherIsBetter={true}
            period="avg progress vs prev cycle"
          />
          <div className="insight-detail">On-premises Linux + PostgreSQL target</div>
        </div>
      </section>

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head">
          <div>
            <h3>20-Phase BITSCOM implementation roadmap</h3>
            <p>
              Select any phase to inspect deliverables and launch its live banking security workspace.
            </p>
          </div>
          <div className="seg-filter" role="tablist" aria-label="Filter roadmap phases">
            {(
              [
                ['ALL', 'All 20'],
                ['FOUNDATION', '01–05 Foundation'],
                ['CORE_OPS', '06–10 Core Ops'],
                ['INTELLIGENCE', '11–14 CMDB & SOC'],
                ['LAUNCH', '15–20 Gov & Launch'],
              ] as [PhaseGroup, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                className={group === k ? 'active' : ''}
                onClick={() => setGroup(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="roadmap-split">
          <div className="phase-grid">
            {filteredPhases.map((p) => (
              <button
                key={p.phase}
                className={`phase-card ${selectedPhase.phase === p.phase ? 'selected' : ''}`}
                onClick={() => setSelectedPhase(p)}
              >
                <div className="phase-card-top">
                  <span className="phase-num tabular-nums">Phase {p.phase}</span>
                  <span className={`status-pill ${p.status.toLowerCase()}`}>
                    {p.status.replaceAll('_', ' ').toLowerCase()}
                  </span>
                </div>
                <b>{p.name}</b>
                <small>{p.outcome}</small>
                <div className="phase-progress-row">
                  <div className="progress-track">
                    <span
                      className={
                        p.completionPct >= 90
                          ? 'bar-green'
                          : p.completionPct >= 75
                          ? 'bar-blue'
                          : 'bar-amber'
                      }
                      style={{ width: `${p.completionPct}%` }}
                    />
                  </div>
                  <strong className="tabular-nums">{p.completionPct}%</strong>
                </div>
              </button>
            ))}
          </div>

          <aside className="phase-inspector">
            <div className="phase-inspector-head">
              <span className="cat-meta-text tabular-nums">
                Phase {selectedPhase.phase} · {selectedPhase.workstream} · {selectedPhase.duration}
              </span>
              <h4>{selectedPhase.name}</h4>
              <p>{selectedPhase.objective}</p>
            </div>
            <div className="phase-deliverables">
              <div className="phase-sublabel">Key deliverables</div>
              <ul>
                {selectedPhase.deliverables.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
            <div className="phase-inspector-foot">
              <span className="cat-meta-text">Outcome: {selectedPhase.outcome}</span>
              <button
                className="btn-primary"
                onClick={() =>
                  onNavigate(
                    selectedPhase.targetView === 'ROADMAP'
                      ? 'ENTERPRISE_SUITE'
                      : selectedPhase.targetView
                  )
                }
              >
                {selectedPhase.targetView === 'ROADMAP'
                  ? 'Explore enterprise modules'
                  : 'Open module workspace'}{' '}
                <ArrowRight size={14} />
              </button>
            </div>
          </aside>
        </div>
      </section>

      <div className="admin-grid second-row">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Production readiness checklist</h3>
              <p>12 mandatory go-live verification gates across Phases 01–20</p>
            </div>
            <span className="data-tag tabular-nums">
              {data.readinessSummary.completed}/{data.readinessSummary.total} COMPLETE
            </span>
          </div>
          <div className="readiness-list">
            {data.readinessChecklist.map((gate) => (
              <button
                key={gate.id}
                className={`readiness-row ${gate.done ? 'done' : ''}`}
                disabled={busyId === gate.id}
                onClick={() => onToggleReadiness(gate.id)}
              >
                <span className="readiness-check">
                  {gate.done ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                </span>
                <div className="readiness-copy">
                  <b>{gate.title}</b>
                  <small>
                    {gate.phases} · {gate.owner}
                  </small>
                </div>
                <span className={`status-pill ${gate.done ? 'approved' : 'pending'}`}>
                  {gate.done ? 'verified' : 'pending'}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Delivery schedule &amp; workstreams</h3>
              <p>Indicative cross-team execution sequence and current progress</p>
            </div>
            <button className="text-btn" onClick={() => onNavigate('ENTERPRISE_SUITE')}>
              14 Enterprise modules <ArrowRight size={14} />
            </button>
          </div>
          <div className="framework-list">
            {data.deliverySchedule.map((ws) => (
              <div className="framework-row" key={ws.workstream}>
                <div className="framework-top">
                  <div>
                    <b>{ws.workstream}</b>
                    <span className="cat-meta-text">
                      Phases {ws.phases} · Est. {ws.duration}
                    </span>
                  </div>
                  <div className="framework-score">
                    <strong className="tabular-nums">{ws.progressPct}%</strong>
                  </div>
                </div>
                <div className="progress-track">
                  <span
                    className={
                      ws.progressPct >= 88
                        ? 'bar-green'
                        : ws.progressPct >= 75
                        ? 'bar-blue'
                        : 'bar-amber'
                    }
                    style={{ width: `${ws.progressPct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
