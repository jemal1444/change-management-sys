import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ClipboardCheck,
  LockKeyhole,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { createRecord, RecordType, WorkRecord } from '../api';
import {
  createKnowledgeArticle,
  createPolicy,
  createResilienceTest,
  submitServiceRequest,
} from '../platformApi';
import {
  ALL_SERVICE_TASK_OPTIONS,
  getServiceTaskSchema,
  SERVICE_TASK_SCHEMAS,
} from '../serviceTaskSchemas';

export type CreatedTaskResult = {
  record: WorkRecord;
  taskKey: string;
  taskLabel: string;
  mandatoryStepsCount: number;
};

export function ServiceTaskRecordModal({
  open,
  activeNavKey,
  overrideRecordType,
  requesterEmail,
  onClose,
  onCreated,
}: {
  open: boolean;
  activeNavKey: string;
  overrideRecordType?: RecordType | null;
  requesterEmail?: string;
  onClose: () => void;
  onCreated: (result: CreatedTaskResult) => Promise<void> | void;
}) {
  const initialTaskKey = useMemo(() => {
    if (overrideRecordType && SERVICE_TASK_SCHEMAS[overrideRecordType]) {
      return overrideRecordType;
    }
    return SERVICE_TASK_SCHEMAS[activeNavKey] ? activeNavKey : 'HOME';
  }, [activeNavKey, overrideRecordType]);

  const [selectedTaskKey, setSelectedTaskKey] = useState(initialTaskKey);
  const schema = useMemo(() => getServiceTaskSchema(selectedTaskKey), [selectedTaskKey]);

  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState(schema.defaultPriority);
  const [service, setService] = useState(schema.defaultService);
  const [affectedAsset, setAffectedAsset] = useState(schema.defaultAsset);
  const [owner, setOwner] = useState(schema.defaultOwner);
  const [description, setDescription] = useState('');
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [validationError, setValidationError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Sync template defaults whenever modal opens or selected task changes
  useEffect(() => {
    if (!open) return;
    setSelectedTaskKey(initialTaskKey);
  }, [open, initialTaskKey]);

  useEffect(() => {
    const s = getServiceTaskSchema(selectedTaskKey);
    setPriority(s.defaultPriority);
    setService(s.defaultService);
    setAffectedAsset(s.defaultAsset);
    setOwner(s.defaultOwner);
    const defaults: Record<string, string> = {};
    s.mandatoryFields.forEach((f) => {
      defaults[f.id] = f.defaultValue ?? (f.options ? f.options[0] : '');
    });
    setFieldValues(defaults);
    // Start mandatory creation gates unchecked so operator consciously completes or confirms them
    const initialChecks: Record<number, boolean> = {};
    s.mandatorySteps.forEach((st) => {
      if (st.isMandatoryGate) {
        initialChecks[st.step] = st.step === 1; // Step 1 Initiation is active by opening form
      }
    });
    setCheckedSteps(initialChecks);
    setValidationError('');
  }, [selectedTaskKey, open]);

  if (!open) return null;

  const mandatoryGateSteps = schema.mandatorySteps.filter((s) => s.isMandatoryGate);
  const downstreamSteps = schema.mandatorySteps.filter((s) => !s.isMandatoryGate);
  const completedMandatoryCount = mandatoryGateSteps.filter((s) => checkedSteps[s.step]).length;
  const allMandatoryStepsVerified =
    mandatoryGateSteps.length > 0 && completedMandatoryCount === mandatoryGateSteps.length;

  const handleConfirmAllMandatorySteps = () => {
    const next: Record<number, boolean> = {};
    mandatoryGateSteps.forEach((s) => {
      next[s.step] = true;
    });
    setCheckedSteps(next);
    setValidationError('');
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      setValidationError('Provide a concise, auditable record title.');
      return;
    }
    if (!service.trim() || !affectedAsset.trim() || !owner.trim()) {
      setValidationError('Business Service, Affected Asset, and Responsible Owner are mandatory.');
      return;
    }
    for (const f of schema.mandatoryFields) {
      if (!String(fieldValues[f.id] || '').trim()) {
        setValidationError(`Complete mandatory field: ${f.label.replace(/\s*\*$/, '')}.`);
        return;
      }
    }
    if (!allMandatoryStepsVerified) {
      setValidationError(
        `Verify all ${mandatoryGateSteps.length} mandatory intake & control gates before creating this ${schema.taskLabel}.`
      );
      return;
    }

    setSubmitting(true);
    setValidationError('');
    try {
      const metadataLines = schema.mandatoryFields
        .map((f) => `${f.label.replace(/\s*\*$/, '')}: ${fieldValues[f.id]}`)
        .join(' | ');
      const verifiedStepLabels = mandatoryGateSteps.map(
        (s) => `${s.code}. ${s.label} (${s.ownerRole})`
      );
      const composedDescription = [
        description.trim(),
        `[Task: ${schema.domainGroup} -> ${schema.taskLabel}]`,
        metadataLines,
        `Mandatory Gates Verified (${verifiedStepLabels.length}): ${verifiedStepLabels.join(' -> ')}`,
      ]
        .filter(Boolean)
        .join('\n');

      const created = await createRecord({
        type: overrideRecordType || schema.recordType,
        title: title.trim(),
        priority,
        service: service.trim(),
        affectedAsset: affectedAsset.trim(),
        owner: owner.trim(),
        requester: requesterEmail,
        description: composedDescription,
        status: 'NEW',
        category: schema.domainGroup,
        taskKey: schema.navKey,
        taskDomain: schema.taskLabel,
        mandatorySteps: schema.mandatorySteps.map(
          (s) =>
            `${s.code} ${s.label} [${s.isMandatoryGate ? 'MANDATORY_GATE_VERIFIED' : 'STAGE_QUEUED'}]`
        ),
        taskMetadata: {
          ...fieldValues,
          domainGroup: schema.domainGroup,
          taskLabel: schema.taskLabel,
          slaSummary: schema.slaSummary,
          totalWorkflowSteps: schema.mandatorySteps.length,
        },
        workflowStep: Math.min(schema.mandatorySteps.length, mandatoryGateSteps.length),
      });

      // Mirror into specialized module stores when creating directly on those operational modules
      if (schema.sideEffectTarget === 'POLICY') {
        await createPolicy({
          title: title.trim(),
          owner: owner.trim(),
          frameworks: fieldValues.frameworkRef ? [fieldValues.frameworkRef] : ['ISO_27001'],
        }).catch(() => {});
      } else if (schema.sideEffectTarget === 'SERVICE_REQUEST') {
        await submitServiceRequest({
          catalogId: 'CAT-01',
          title: title.trim(),
          priority,
          businessService: service.trim(),
        }).catch(() => {});
      } else if (schema.sideEffectTarget === 'RESILIENCE_TEST') {
        await createResilienceTest({
          title: title.trim(),
          type: 'LIVE_FAILOVER',
          rtoAchieved: fieldValues.targetRto || '20m target staged',
        }).catch(() => {});
      } else if (schema.sideEffectTarget === 'KNOWLEDGE_KB' || schema.sideEffectTarget === 'KNOWLEDGE_SOP') {
        await createKnowledgeArticle({
          type: schema.sideEffectTarget === 'KNOWLEDGE_SOP' ? 'SOP' : 'KB',
          title: title.trim(),
          category: fieldValues.docCategory || 'Governance & Operations',
          summary: fieldValues.auditScope || description.trim() || title.trim(),
        }).catch(() => {});
      }

      setTitle('');
      setDescription('');
      await onCreated({
        record: created,
        taskKey: schema.navKey,
        taskLabel: schema.taskLabel,
        mandatoryStepsCount: mandatoryGateSteps.length,
      });
    } catch (err: any) {
      setValidationError(err?.message || 'Unable to create task record. Check permissions and MFA status.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal service-task-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Create ${schema.taskLabel}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <div className="task-modal-eyebrow">
              <span>{schema.domainGroup}</span>
              <small>{schema.recordType} ENGINE</small>
            </div>
            <h2>Create {schema.taskLabel}</h2>
            <p>{schema.subtitle}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="task-modal-context-bar">
          <label className="vendor-field" style={{ flex: 1 }}>
            <span>Active Left-Navbar Service Task</span>
            <select
              value={selectedTaskKey}
              onChange={(e) => setSelectedTaskKey(e.target.value)}
            >
              {ALL_SERVICE_TASK_OPTIONS.map((grp) => (
                <optgroup label={grp.group} key={grp.group}>
                  {grp.items.map((item) => (
                    <option key={item.navKey} value={item.navKey}>
                      {item.taskLabel} ({item.navKey})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="task-modal-sla-pill">
            <ShieldCheck size={14} />
            <div>
              <small>LIFECYCLE SLA TARGETS</small>
              <b>{schema.slaSummary}</b>
            </div>
          </div>
        </div>

        {validationError && (
          <div className="notice" style={{ marginBottom: 14 }}>
            <AlertOctagon size={15} /> {validationError}
          </div>
        )}

        <div className="task-modal-scroll">
          <div className="form-grid">
            <label className="full">
              Record Title ({schema.taskLabel}) *
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`Enter concise ${schema.taskLabel.toLowerCase()} title...`}
              />
            </label>

            <label>
              Priority / Severity *
              <select value={priority} onChange={(e) => setPriority(e.target.value as any)}>
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </label>

            <label>
              Business Service *
              <input
                value={service}
                onChange={(e) => setService(e.target.value)}
                placeholder="Core Banking / Digital Banking"
              />
            </label>

            <label>
              Affected CI / System Asset *
              <input
                value={affectedAsset}
                onChange={(e) => setAffectedAsset(e.target.value)}
                placeholder="CBS-DB-PROD-01"
              />
            </label>

            <label>
              Responsible Team / Owner *
              <input
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                placeholder="Owner team"
              />
            </label>

            {schema.mandatoryFields.map((field) => (
              <label
                key={field.id}
                className={field.type === 'textarea' ? 'full' : ''}
              >
                {field.label}
                {field.type === 'select' ? (
                  <select
                    value={fieldValues[field.id] || ''}
                    onChange={(e) =>
                      setFieldValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                    }
                  >
                    {(field.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea
                    value={fieldValues[field.id] || ''}
                    onChange={(e) =>
                      setFieldValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                    }
                    placeholder={field.placeholder}
                  />
                ) : (
                  <input
                    type={field.type}
                    value={fieldValues[field.id] || ''}
                    onChange={(e) =>
                      setFieldValues((prev) => ({ ...prev, [field.id]: e.target.value }))
                    }
                    placeholder={field.placeholder}
                  />
                )}
              </label>
            ))}

            <label className="full">
              Additional Context / Operational Notes
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Supporting context, dependencies, or audit remarks..."
              />
            </label>
          </div>

          {/* Mandatory Service Task Workflow Steps & Gates */}
          <div className="task-steps-panel">
            <div className="task-steps-head">
              <div>
                <h4>
                  <ClipboardCheck size={15} /> Mandatory Pre-Creation &amp; Governance Steps (
                  {completedMandatoryCount} / {mandatoryGateSteps.length} verified ·{' '}
                  {schema.mandatorySteps.length} total stages)
                </h4>
                <p>
                  Every mandatory intake gate must be completed before registering this service task.
                </p>
              </div>
              <button
                type="button"
                className="btn-inline primary"
                onClick={handleConfirmAllMandatorySteps}
              >
                <CheckCircle2 size={13} /> Verify All Mandatory Steps
              </button>
            </div>

            <div className="progress-track" style={{ marginBottom: 12 }}>
              <span
                className={allMandatoryStepsVerified ? 'bar-green' : 'bar-amber'}
                style={{
                  width: `${Math.max(
                    8,
                    Math.round((completedMandatoryCount / Math.max(1, mandatoryGateSteps.length)) * 100)
                  )}%`,
                }}
              />
            </div>

            <div className="task-mandatory-gates-grid">
              {mandatoryGateSteps.map((st) => {
                const checked = Boolean(checkedSteps[st.step]);
                return (
                  <label
                    key={st.step}
                    className={`task-step-check ${checked ? 'checked' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setCheckedSteps((prev) => ({ ...prev, [st.step]: e.target.checked }))
                      }
                    />
                    <div className="task-step-body">
                      <div className="task-step-top">
                        <span className="record-key">STEP {st.code}</span>
                        <b>{st.label}</b>
                        {st.gate && <small className="task-gate-tag">{st.gate}</small>}
                      </div>
                      <div className="task-step-meta">
                        Role: {st.ownerRole} · SLA: {st.slaHours}h · <em>Mandatory Gate</em>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {downstreamSteps.length > 0 && (
              <div className="task-downstream-box">
                <div className="task-downstream-label">
                  <LockKeyhole size={12} /> Queued Post-Creation Mandatory Lifecycle Stages ({downstreamSteps.length} stages):
                </div>
                <div className="task-downstream-pills">
                  {downstreamSteps.map((st) => (
                    <span key={st.step} className="task-downstream-chip">
                      {st.code}. {st.label} <small>({st.ownerRole})</small>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={submitting || !allMandatoryStepsVerified}
            onClick={handleSubmit}
          >
            <Plus size={16} />{' '}
            {submitting
              ? 'Creating Task Record...'
              : `Create ${schema.taskLabel} (${completedMandatoryCount}/${mandatoryGateSteps.length} Steps)`}
          </button>
        </div>
      </div>
    </div>
  );
}
