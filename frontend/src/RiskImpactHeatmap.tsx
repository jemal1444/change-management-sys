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

const CATEGORY_COLOR_MAP: Record<string, string> = {
  'Core Banking': '#22d3ee',
  'Identity & IAM': '#a78bfa',
  'Third-party Integration': '#f43f5e',
  'Digital Banking': '#38bdf8',
  'Data & Analytics': '#f59e0b',
  'Payment Gateway': '#fb923c',
  Infrastructure: '#10b981',
  'Network Security': '#2dd4bf',
};

const FALLBACK_COLORS = ['#38bdf8', '#a78bfa', '#f59e0b', '#10b981', '#fb7185', '#22d3ee'];

export function getRiskCategory(risk: WorkRecord): string {
  return (risk.service || 'General Security').trim() || 'General Security';
}

export function getRiskCategoryColor(category: string): string {
  if (CATEGORY_COLOR_MAP[category]) return CATEGORY_COLOR_MAP[category];
  let hash = 0;
  for (let i = 0; i < category.length; i += 1) {
    hash = (hash * 31 + category.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

const PROBABILITY_LEVELS = [
  { level: 5, short: 'P5', label: 'Almost Certain' },
  { level: 4, short: 'P4', label: 'Likely' },
  { level: 3, short: 'P3', label: 'Possible' },
  { level: 2, short: 'P2', label: 'Unlikely' },
  { level: 1, short: 'P1', label: 'Rare' },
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
  const baseProb =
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

  let frequency = baseProb;
  let impact = baseImpact;
  if (mode === 'RESIDUAL') {
    const progress = risk.treatmentProgress ?? 0;
    const probReduction = progress >= 80 ? 2 : progress >= 45 ? 1 : 0;
    const impactReduction = progress >= 95 ? 1 : 0;
    frequency = Math.max(1, baseProb - probReduction);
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
  selectedCategory: controlledCategory,
  onCategoryChange,
  onOpenCellModal,
}: {
  risks: WorkRecord[];
  selection: HeatmapSelection;
  onSelect: (next: HeatmapSelection) => void;
  mode: ExposureMode;
  onModeChange: (nextMode: ExposureMode) => void;
  selectedCategory?: string | null;
  onCategoryChange?: (nextCategory: string | null) => void;
  onOpenCellModal?: (ctx: HeatmapCellContext, focusedRisk?: WorkRecord) => void;
}) {
  const [hoveredCell, setHoveredCell] = useState<{ frequency: number; impact: number } | null>(
    null
  );
  const [internalCategory, setInternalCategory] = useState<string | null>(null);
  const selectedCategory =
    controlledCategory !== undefined ? controlledCategory : internalCategory;
  const setCategory = onCategoryChange ?? setInternalCategory;

  const activeRisks = useMemo(
    () => risks.filter((r) => !['CLOSED', 'RESOLVED', 'REJECTED'].includes(r.status)),
    [risks]
  );

  const categorySummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of activeRisks) {
      const cat = getRiskCategory(r);
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count, color: getRiskCategoryColor(name) }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [activeRisks]);

  const plottedRisks = useMemo(() => {
    if (!selectedCategory) return activeRisks;
    return activeRisks.filter((r) => getRiskCategory(r) === selectedCategory);
  }, [activeRisks, selectedCategory]);

  const matrix = useMemo(() => {
    const map = new Map<
      string,
      { frequency: number; impact: number; score: number; band: RiskBand; items: WorkRecord[] }
    >();
    for (const p of PROBABILITY_LEVELS) {
      for (const im of IMPACT_LEVELS) {
        const score = p.level * im.level;
        const band: RiskBand =
          score >= 15 ? 'CRITICAL' : score >= 9 ? 'HIGH' : score >= 5 ? 'MEDIUM' : 'LOW';
        map.set(`${p.level}-${im.level}`, {
          frequency: p.level,
          impact: im.level,
          score,
          band,
          items: [],
        });
      }
    }
    for (const risk of plottedRisks) {
      const coords = getRiskCoordinates(risk, mode);
      const cell = map.get(`${coords.frequency}-${coords.impact}`);
      if (cell) cell.items.push(risk);
    }
    return map;
  }, [plottedRisks, mode]);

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

  const inspectedProbMeta = inspectedCell
    ? PROBABILITY_LEVELS.find((f) => f.level === inspectedCell.frequency)
    : null;
  const inspectedImpactMeta = inspectedCell
    ? IMPACT_LEVELS.find((i) => i.level === inspectedCell.impact)
    : null;

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h3>
            <ShieldAlert size={16} /> Probability &times; Impact Risk Heatmap
          </h3>
          <p>
            Interactive 5&times;5 risk matrix showing categorized exposure · {plottedRisks.length} of{' '}
            {activeRisks.length} active risks plotted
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
          {(selection || selectedCategory) && (
            <button
              type="button"
              className="btn-inline"
              onClick={() => {
                onSelect(null);
                setCategory(null);
              }}
              title="Reset heatmap & category filter"
            >
              <X size={12} /> Reset
            </button>
          )}
        </div>
      </div>

      <div className="heatmap-cat-bar" role="group" aria-label="Filter heatmap by risk category">
        <button
          type="button"
          className={`cat-filter-chip ${selectedCategory === null ? 'active' : ''}`}
          onClick={() => setCategory(null)}
        >
          <span>All categories</span>
          <strong className="tabular-nums">{activeRisks.length}</strong>
        </button>
        {categorySummary.map((cat) => {
          const active = selectedCategory === cat.name;
          return (
            <button
              key={cat.name}
              type="button"
              aria-pressed={active}
              className={`cat-filter-chip ${active ? 'active' : ''}`}
              onClick={() => setCategory(active ? null : cat.name)}
            >
              <i style={{ background: cat.color }} />
              <span>{cat.name}</span>
              <strong className="tabular-nums">{cat.count}</strong>
            </button>
          );
        })}
      </div>

      <div className="heatmap-wrap">
        <div className="heatmap-y-label">Probability</div>
        <div className="heatmap-body">
          <div
            className="heatmap-grid"
            role="grid"
            aria-label="5 by 5 risk probability and impact heatmap"
          >
            {PROBABILITY_LEVELS.map((prob) => (
              <div className="heatmap-row heatmap-row-labeled" key={prob.level} role="row">
                <span className="heatmap-axis-label" title={prob.label}>
                  <b className="tabular-nums">{prob.short}</b>
                  <small>{prob.label}</small>
                </span>
                {IMPACT_LEVELS.map((imp) => {
                  const cell = matrix.get(`${prob.level}-${imp.level}`)!;
                  const count = cell.items.length;
                  const isCellSelected =
                    selection?.kind === 'CELL' &&
                    selection.frequency === prob.level &&
                    selection.impact === imp.level;
                  const isBandDimmed =
                    selection?.kind === 'BAND' && selection.band !== cell.band;

                  const cellCategories = Array.from(
                    new Set(cell.items.map((item) => getRiskCategory(item)))
                  );

                  return (
                    <button
                      key={`${prob.level}-${imp.level}`}
                      type="button"
                      role="gridcell"
                      aria-pressed={isCellSelected}
                      aria-label={`Probability ${prob.level} (${prob.label}) by Impact ${imp.level} (${imp.label}), score ${cell.score}, ${count} risks`}
                      className={`heatmap-cell band-${cell.band.toLowerCase()} ${
                        count > 0 ? 'has-items' : ''
                      } ${isCellSelected ? 'selected' : ''} ${isBandDimmed ? 'dimmed' : ''}`}
                      title={
                        cellCategories.length
                          ? `${prob.short}×${imp.short} (${cell.score}/25): ${cellCategories.join(', ')}`
                          : `${prob.short}×${imp.short} (${cell.score}/25)`
                      }
                      onMouseEnter={() => setHoveredCell({ frequency: prob.level, impact: imp.level })}
                      onMouseLeave={() => setHoveredCell(null)}
                      onFocus={() => setHoveredCell({ frequency: prob.level, impact: imp.level })}
                      onBlur={() => setHoveredCell(null)}
                      onClick={() => {
                        onSelect(
                          isCellSelected
                            ? null
                            : { kind: 'CELL', frequency: prob.level, impact: imp.level, mode }
                        );
                        if (cell.items.length > 0 && onOpenCellModal && !isCellSelected && cell.items.length > 1) {
                          onOpenCellModal(
                            {
                              frequency: prob.level,
                              impact: imp.level,
                              freqLabel: prob.label,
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
                        {prob.short}&times;{imp.short}={cell.score}
                      </small>
                      {cellCategories.length > 0 && (
                        <div className="heatmap-cell-dots" aria-hidden="true">
                          {cellCategories.slice(0, 4).map((cat) => (
                            <span
                              key={cat}
                              style={{ background: getRiskCategoryColor(cat) }}
                              title={cat}
                            />
                          ))}
                        </div>
                      )}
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
        {inspectedCell && inspectedProbMeta && inspectedImpactMeta ? (
          <div className="inspector-content">
            <div className="inspector-header">
              <div className="inspector-title">
                <span className={`inspector-band band-${inspectedCell.band.toLowerCase()}`}>
                  {inspectedCell.band}
                </span>
                <b>
                  {inspectedProbMeta.short} {inspectedProbMeta.label} &times;{' '}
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
                {inspectedCell.items.map((item) => {
                  const cat = getRiskCategory(item);
                  const catColor = getRiskCategoryColor(cat);
                  return (
                    <button
                      type="button"
                      className="inspector-risk-item inspector-risk-btn"
                      key={item.id}
                      onClick={() =>
                        onOpenCellModal?.(
                          {
                            frequency: inspectedCell.frequency,
                            impact: inspectedCell.impact,
                            freqLabel: inspectedProbMeta.label,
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
                      <span className="inspector-cat-pill">
                        <i style={{ background: catColor }} />
                        {cat}
                      </span>
                      <span className="inspector-risk-name">{item.title}</span>
                      <span className="cat-meta-text tabular-nums">
                        {item.treatmentProgress ?? 40}% treated
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="cat-meta-text">
                No active risks at this probability and impact coordinate
                {selectedCategory ? ` for ${selectedCategory}` : ''}.
              </div>
            )}
          </div>
        ) : (
          <div className="inspector-empty">
            Hover or click any matrix cell to inspect categorized risk exposure, or filter by domain/severity band above.
          </div>
        )}
      </div>
    </section>
  );
}
