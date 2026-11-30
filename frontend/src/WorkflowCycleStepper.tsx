import { Check, ChevronRight, Clock3, RotateCcw, ShieldCheck } from 'lucide-react';
import { MODULE_WORKFLOWS, ModuleWorkflowKey } from './workflows';

export function WorkflowCycleStepper({
  domain,
  currentStep,
  itemLabel,
  stepCounts,
  selectedFilterStep,
  onSelectStep,
  onAdvanceStep,
  onStepTo,
  busy = false,
  variant = 'board',
}: {
  domain: ModuleWorkflowKey;
  currentStep?: number;
  itemLabel?: string;
  stepCounts?: Record<number, number>;
  selectedFilterStep?: number | null;
  onSelectStep?: (step: number | null) => void;
  onAdvanceStep?: (nextStep: number) => void;
  onStepTo?: (targetStep: number) => void;
  busy?: boolean;
  variant?: 'board' | 'interactive';
}) {
  const spec = MODULE_WORKFLOWS[domain];
  const totalSteps = spec.steps.length;
  const activeStep = Math.min(totalSteps, Math.max(1, currentStep ?? 1));
  const activeDef = spec.steps[activeStep - 1] ?? spec.steps[0];

  if (variant === 'board') {
    const populatedCount = Object.values(stepCounts || {}).reduce((s, n) => s + n, 0);
    return (
      <section className="panel workflow-board-panel" aria-label={spec.title}>
        <div className="panel-head">
          <div>
            <h3>
              <ShieldCheck size={16} /> {spec.title} ({totalSteps} workflow steps)
            </h3>
            <p>
              {spec.subtitle} · <span className="tabular-nums">{spec.slaSummary}</span>
            </p>
          </div>
          <div className="heatmap-head-controls">
            {selectedFilterStep && onSelectStep ? (
              <button
                type="button"
                className="btn-inline"
                onClick={() => onSelectStep(null)}
              >
                <RotateCcw size={12} /> Show all steps ({populatedCount})
              </button>
            ) : (
              <span className="data-tag tabular-nums">{totalSteps} STAGES ACTIVE</span>
            )}
          </div>
        </div>
        <div className="wf-board-scroll">
          <div className="wf-board-track">
            {spec.steps.map((st, idx) => {
              const count = stepCounts?.[st.step] ?? 0;
              const isFiltered = selectedFilterStep === st.step;
              const hasItems = count > 0;
              return (
                <div className="wf-step-node-wrap" key={st.step}>
                  <button
                    type="button"
                    className={`wf-board-step ${hasItems ? 'populated' : ''} ${
                      isFiltered ? 'selected' : ''
                    }`}
                    onClick={() =>
                      onSelectStep && onSelectStep(isFiltered ? null : st.step)
                    }
                    title={`${st.code} ${st.label} · Owner: ${st.ownerRole} · SLA: ${st.slaHours}h`}
                  >
                    <div className="wf-step-top">
                      <span className="wf-step-code tabular-nums">{st.code}</span>
                      {count > 0 && (
                        <strong className="wf-step-count tabular-nums">{count}</strong>
                      )}
                    </div>
                    <b className="wf-step-label">{st.label}</b>
                    <small className="wf-step-role">{st.ownerRole}</small>
                    {st.gate && <span className="wf-step-gate">{st.gate}</span>}
                  </button>
                  {idx < spec.steps.length - 1 && (
                    <ChevronRight size={13} className="wf-step-arrow" aria-hidden="true" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  const isCompleted = activeStep >= totalSteps;
  const pct = Math.round((activeStep / totalSteps) * 100);

  return (
    <div className="wf-interactive-box">
      <div className="wf-interactive-head">
        <div>
          <span className="wf-kicker">
            {itemLabel ? `${itemLabel} · ` : ''}STAGE {activeDef.code} OF {totalSteps}
          </span>
          <h4>
            {activeDef.label}{' '}
            <span className="cat-meta-text tabular-nums">({pct}% lifecycle complete)</span>
          </h4>
          <p className="cat-meta-text">
            Stage Owner: <b>{activeDef.ownerRole}</b> · Stage SLA:{' '}
            <span className="tabular-nums">
              {activeDef.slaHours < 1
                ? `${Math.round(activeDef.slaHours * 60)}m`
                : `${activeDef.slaHours}h`}
            </span>
            {activeDef.gate ? ` · Control Gate: ${activeDef.gate}` : ''}
          </p>
        </div>
        <div className="row-actions">
          {activeStep > 1 && onStepTo && (
            <button
              type="button"
              className="btn-inline"
              disabled={busy}
              onClick={() => onStepTo(activeStep - 1)}
            >
              <RotateCcw size={12} /> Return step
            </button>
          )}
          {!isCompleted && onAdvanceStep && (
            <button
              type="button"
              className="btn-inline primary"
              disabled={busy}
              onClick={() => onAdvanceStep(activeStep + 1)}
            >
              Advance to {spec.steps[activeStep]?.code} {spec.steps[activeStep]?.label}
            </button>
          )}
        </div>
      </div>

      <div className="wf-linear-progress">
        <div className="progress-track">
          <span
            className={isCompleted ? 'bar-green' : 'bar-cyan'}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="wf-steps-grid">
        {spec.steps.map((st) => {
          const done = st.step < activeStep || (isCompleted && st.step === totalSteps);
          const current = st.step === activeStep && !isCompleted;
          return (
            <button
              key={st.step}
              type="button"
              disabled={busy || !onStepTo}
              className={`wf-step-chip ${done ? 'done' : ''} ${current ? 'current' : ''}`}
              onClick={() => onStepTo && onStepTo(st.step)}
              title={`Click to transition to ${st.code} ${st.label}`}
            >
              <span className="wf-chip-dot">
                {done ? <Check size={10} /> : <span className="tabular-nums">{st.code}</span>}
              </span>
              <span className="wf-chip-copy">
                <b>{st.label}</b>
                <small className="tabular-nums">
                  {st.ownerRole} ·{' '}
                  {st.slaHours < 1 ? `${Math.round(st.slaHours * 60)}m` : `${st.slaHours}h`}
                </small>
              </span>
              {current && <Clock3 size={11} className="wf-current-icon" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
