import { useMemo, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { WorkRecord } from './api';

export type ExposureMode = 'INHERENT' | 'RESIDUAL';
export type RiskBand = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type HeatmapSelection =
  | { kind: 'CELL'; frequency: number; impact: number; mode: ExposureMode }
  | { kind: 'BAND'; band: RiskBand; mode: ExposureMode }
  | null;

export type HeatmapCellContext = {
  frequency: number;
  impact: number;
  freqLabel: string;
  impactLabel: string;
  score: number;
  band: RiskBand;
  mode: ExposureMode;
  risks: WorkRecord[];
};

const FREQUENCY_LEVELS = [
  { level: 5, short: 'F5', label: 'Almost Certain' },
  { level: 4, short: 'F4', label: 'Likely' },
  { level: 3, short: 'F3', label: 'Possible' },
  { level: 2, short: 'F2', label: 'Unlikely' },
  { level: 1, short: 'F1', label: 'Rare' },
];

const IMPACT_LEVELS = [
  { level: 1, short: 'I1', label: 'Insignificant' },
  { level: 2, short: 'I2', label: 'Minor' },
  { level: 3, short: 'I3', label: 'Moderate' },
  { level: 4, short: 'I4', label: 'Major' },
  { level: 5, short: 'I5', label: 'Catastrophic' },
];

export function getRiskCoordinates(
  risk: WorkRecord,
  mode: ExposureMode
): { frequency: number; impact: number; score: number; band: RiskBand } {
  const baseFreq =
    risk.likelihood ??
    (risk.priority === 'CRITICAL'
      ? 4
      : risk.priority === 'HIGH'
      ? 4
      : risk.priority === 'MEDIUM'
      ? 3
      : 2);
  const baseImpact =
    risk.impact ??
    (risk.priority === 'CRITICAL'
      ? 5
      : risk.priority === 'HIGH'
      ? 4
      : risk.priority === 'MEDIUM'
      ? 3
      : 2);

  let frequency = baseFreq;
  let impact = baseImpact;
  if (mode === 'RESIDUAL') {
    const progress = risk.treatmentProgress ?? 0;
    const freqReduction = progress >= 80 ? 2 : progress >= 45 ? 1 : 0;
    const impactReduction = progress >= 95 ? 1 : 0;
    frequency = Math.max(1, baseFreq - freqReduction);
    impact = Math.max(1, baseImpact - impactReduction);
  }

  const score = frequency * impact;
  const band: RiskBand =
    score >= 15 ? 'CRITICAL' : score >= 9 ? 'HIGH' : score >= 5 ? 'MEDIUM' : 'LOW';
  return { frequency, impact, score, band };
}

export function RiskImpactHeatmap({
  risks,
  selection,
  onSelect,
  mode,
  onModeChange,
  onOpenCellModal,
}: {
  risks: WorkRecord[];
  selection: HeatmapSelection;
  onSelect: (next: HeatmapSelection) => void;
  mode: ExposureMode;
  onModeChange: (nextMode: ExposureMode) => void;
  onOpenCellModal?: (ctx: HeatmapCellContext, focusedRisk?: WorkRecord) => void;
}) {
  const [hoveredCell, setHoveredCell] = useState<{ frequency: number; impact: number } | null>(
    null
  );

  const activeRisks = useMemo(
    () => risks.filter((r) => !['CLOSED', 'RESOLVED', 'REJECTED'].includes(r.status)),
    [risks]
  );

  const matrix = useMemo(() => {
    const map = new Map<string, { frequency: number; impact: number; score: number; band: RiskBand; items: WorkRecord[] }>();
    for (const f of FREQUENCY_LEVELS) {
      for (const im of IMPACT_LEVELS) {
        const score = f.level * im.level;
        const band: RiskBand =
          score >= 15 ? 'CRITICAL' : score >= 9 ? 'HIGH' : score >= 5 ? 'MEDIUM' : 'LOW';
        map.set(`${f.level}-${im.level}`, {
          frequency: f.level,
          impact: im.level,
          score,
          band,
          items: [],
        });
      }
    }
    for (const risk of activeRisks) {
      const coords = getRiskCoordinates(risk, mode);
      const cell = map.get(`${coords.frequency}-${coords.impact}`);
      if (cell) cell.items.push(risk);
    }
    return map;
  }, [activeRisks, mode]);

  const bandCounts = useMemo(() => {
    const counts: Record<RiskBand, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    for (const cell of matrix.values()) {
      counts[cell.band] += cell.items.length;
    }
    return counts;
  }, [matrix]);

  const inspectedCoords =
    hoveredCell ??
    (selection?.kind === 'CELL'
      ? { frequency: selection.frequency, impact: selection.impact }
      : null);

  const inspectedCell = inspectedCoords
    ? matrix.get(`${inspectedCoords.frequency}-${inspectedCoords.impact}`) ?? null
    : null;

  const inspectedFreqMeta = inspectedCell
    ? FREQUENCY_LEVELS.find((f) => f.level === inspectedCell.frequency)
    : null;
  const inspectedImpactMeta = inspectedCell
    ? IMPACT_LEVELS.find((i) => i.level === inspectedCell.impact)
    : null;

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h3>
            <ShieldAlert size={16} /> Risk frequency &amp; impact heatmap
          </h3>
          <p>
            Click any cell or severity band to isolate matching risks · {activeRisks.length} active risks plotted
          </p>
        </div>
        <div className="heatmap-head-controls">
          <div className="seg-filter" role="tablist" aria-label="Exposure calculation mode">
            <button
              type="button"
              className={mode === 'INHERENT' ? 'active' : ''}
              onClick={() => {
                onModeChange('INHERENT');
                onSelect(null);
              }}
            >
              Inherent
            </button>
            <button
              type="button"
              className={mode === 'RESIDUAL' ? 'active' : ''}
              onClick={() => {
                onModeChange('RESIDUAL');
                onSelect(null);
              }}
            >
              Residual
            </button>
          </div>
          {selection && (
            <button
              type="button"
              className="btn-inline"
              onClick={() => onSelect(null)}
              title="Reset heatmap filter"
            >
              <X size={12} /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="heatmap-wrap">
        <div className="heatmap-y-label">Frequency</div>
        <div className="heatmap-body">
          <div className="heatmap-grid" role="grid" aria-label="5 by 5 risk frequency and impact heatmap">
            {FREQUENCY_LEVELS.map((freq) => (
              <div className="heatmap-row heatmap-row-labeled" key={freq.level} role="row">
                <span className="heatmap-axis-label" title={freq.label}>
                  <b className="tabular-nums">{freq.short}</b>
                  <small>{freq.label}</small>
                </span>
                {IMPACT_LEVELS.map((imp) => {
                  const cell = matrix.get(`${freq.level}-${imp.level}`)!;
                  const count = cell.items.length;
                  const isCellSelected =
                    selection?.kind === 'CELL' &&
                    selection.frequency === freq.level &&
                    selection.impact === imp.level;
                  const isBandDimmed =
                    selection?.kind === 'BAND' && selection.band !== cell.band;

                  return (
                    <button
                      key={`${freq.level}-${imp.level}`}
                      type="button"
                      role="gridcell"
                      aria-pressed={isCellSelected}
                      aria-label={`Frequency ${freq.level} (${freq.label}) by Impact ${imp.level} (${imp.label}), score ${cell.score}, ${count} risks`}
                      className={`heatmap-cell band-${cell.band.toLowerCase()} ${
                        count > 0 ? 'has-items' : ''
                      } ${isCellSelected ? 'selected' : ''} ${isBandDimmed ? 'dimmed' : ''}`}
                      onMouseEnter={() => setHoveredCell({ frequency: freq.level, impact: imp.level })}
                      onMouseLeave={() => setHoveredCell(null)}
                      onFocus={() => setHoveredCell({ frequency: freq.level, impact: imp.level })}
                      onBlur={() => setHoveredCell(null)}
                      onClick={() => {
                        onSelect(
                          isCellSelected
                            ? null
                            : { kind: 'CELL', frequency: freq.level, impact: imp.level, mode }
                        );
                        if (cell.items.length > 1 && onOpenCellModal) {
                          onOpenCellModal(
                            {
                              frequency: freq.level,
                              impact: imp.level,
                              freqLabel: freq.label,
                              impactLabel: imp.label,
                              score: cell.score,
                              band: cell.band,
                              mode,
                              risks: cell.items,
                            },
                            cell.items[0]
                          );
                        }
                      }}
                    >
                      <strong className="tabular-nums">{count}</strong>
                      <small className="tabular-nums">
                        {freq.level}&times;{imp.level}={cell.score}
                      </small>
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="heatmap-x-ticks heatmap-x-labeled">
              <span />
              {IMPACT_LEVELS.map((imp) => (
                <span key={imp.level} title={imp.label}>
                  <b className="tabular-nums">{imp.short}</b>
                  <small>{imp.label}</small>
                </span>
              ))}
            </div>
          </div>
          <div className="heatmap-x-label">Business &amp; Security Impact</div>

          <div className="heatmap-band-bar" role="group" aria-label="Filter by exposure severity band">
            {(
              [
                { band: 'LOW' as const, label: 'Low (1–4)', dot: 'dot-low' },
                { band: 'MEDIUM' as const, label: 'Medium (5–8)', dot: 'dot-med' },
                { band: 'HIGH' as const, label: 'High (9–14)', dot: 'dot-high' },
                { band: 'CRITICAL' as const, label: 'Critical (15–25)', dot: 'dot-crit' },
              ]
            ).map((b) => {
              const active = selection?.kind === 'BAND' && selection.band === b.band;
              return (
                <button
                  key={b.band}
                  type="button"
                  aria-pressed={active}
                  className={`band-chip ${active ? 'active' : ''}`}
                  onClick={() =>
                    onSelect(active ? null : { kind: 'BAND', band: b.band, mode })
                  }
                >
                  <i className={b.dot} />
                  <span>{b.label}</span>
                  <strong className="tabular-nums">{bandCounts[b.band]}</strong>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="heatmap-inspector" aria-live="polite">
        {inspectedCell && inspectedFreqMeta && inspectedImpactMeta ? (
          <div className="inspector-content">
            <div className="inspector-header">
              <div className="inspector-title">
                <span className={`inspector-band band-${inspectedCell.band.toLowerCase()}`}>
                  {inspectedCell.band}
                </span>
                <b>
                  {inspectedFreqMeta.short} {inspectedFreqMeta.label} &times;{' '}
                  {inspectedImpactMeta.short} {inspectedImpactMeta.label}
                </b>
                <span className="cat-meta-text tabular-nums">
                  Exposure score {inspectedCell.score}/25 · {mode.toLowerCase()}
                </span>
              </div>
              <span className="cat-meta-text tabular-nums">
                {inspectedCell.items.length} risk{inspectedCell.items.length === 1 ? '' : 's'}
              </span>
            </div>
            {inspectedCell.items.length ? (
              <div className="inspector-risk-list">
                {inspectedCell.items.map((item) => (
                  <button
                    type="button"
                    className="inspector-risk-item inspector-risk-btn"
                    key={item.id}
                    onClick={() =>
                      onOpenCellModal?.(
                        {
                          frequency: inspectedCell.frequency,
                          impact: inspectedCell.impact,
                          freqLabel: inspectedFreqMeta.label,
                          impactLabel: inspectedImpactMeta.label,
                          score: inspectedCell.score,
                          band: inspectedCell.band,
                          mode,
                          risks: inspectedCell.items,
                        },
                        item
                      )
                    }
                  >
                    <span className="record-key tabular-nums">{item.recordKey}</span>
                    <span className="inspector-risk-name">{item.title}</span>
                    <span className="cat-meta-text tabular-nums">
                      {item.treatmentProgress ?? 40}% treated
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="cat-meta-text">No active risks at this frequency and impact coordinate.</div>
            )}
          </div>
        ) : (
          <div className="inspector-empty">
            Hover or click any matrix cell to inspect risk exposure details, or select a severity band above.
          </div>
        )}
      </div>
    </section>
  );
}
