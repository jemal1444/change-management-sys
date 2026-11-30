import { useMemo, useState } from 'react';
import { Flame, X } from 'lucide-react';
import { WorkRecord } from './api';

export type IncidentSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type TimeGranularity = 'SHIFT_4H' | 'DAY_7D';
export type IncidentScope = 'ALL' | 'ACTIVE';

export type SocTimeBucket = {
  key: string;
  short: string;
  label: string;
  context: string;
};

export type SocHeatmapSelection =
  | {
      kind: 'CELL';
      severity: IncidentSeverity;
      bucketKey: string;
      granularity: TimeGranularity;
    }
  | {
      kind: 'BUCKET';
      bucketKey: string;
      granularity: TimeGranularity;
    }
  | {
      kind: 'SEVERITY';
      severity: IncidentSeverity;
      granularity: TimeGranularity;
    }
  | null;

export type SocHeatmapCellContext = {
  title: string;
  subtitle: string;
  severity?: IncidentSeverity;
  bucket?: SocTimeBucket;
  weightedScore: number;
  incidents: WorkRecord[];
};

const CLOSED_STATUSES = new Set(['CLOSED', 'RESOLVED', 'REJECTED']);

export const SEVERITY_TIERS: {
  key: IncidentSeverity;
  code: string;
  label: string;
  weight: number;
}[] = [
  { key: 'CRITICAL', code: 'SEV-1', label: 'Critical', weight: 4 },
  { key: 'HIGH', code: 'SEV-2', label: 'High', weight: 3 },
  { key: 'MEDIUM', code: 'SEV-3', label: 'Medium', weight: 2 },
  { key: 'LOW', code: 'SEV-4', label: 'Low', weight: 1 },
];

const DEFAULT_SHIFT_WINDOWS: SocTimeBucket[] = [
  { key: '00-04', label: '00:00–04:00 UTC', short: '00–04', context: 'Overnight Batch' },
  { key: '04-08', label: '04:00–08:00 UTC', short: '04–08', context: 'Pre-Market' },
  { key: '08-12', label: '08:00–12:00 UTC', short: '08–12', context: 'Morning Peak' },
  { key: '12-16', label: '12:00–16:00 UTC', short: '12–16', context: 'Midday Ops' },
  { key: '16-20', label: '16:00–20:00 UTC', short: '16–20', context: 'Closing Window' },
  { key: '20-24', label: '20:00–24:00 UTC', short: '20–24', context: 'EOD Settlement' },
];

export function resolveIncidentSeverity(inc: WorkRecord): IncidentSeverity {
  const upper = String(inc.priority || 'MEDIUM').toUpperCase();
  if (upper === 'CRITICAL' || upper === 'HIGH' || upper === 'MEDIUM' || upper === 'LOW') {
    return upper;
  }
  return 'MEDIUM';
}

export function resolveIncidentShiftWindow(inc: WorkRecord): string {
  if (inc.shiftWindow) return inc.shiftWindow;
  const dt = new Date(inc.createdAt);
  const hour = Number.isNaN(dt.getTime()) ? 8 : dt.getUTCHours();
  const idx = Math.min(5, Math.max(0, Math.floor(hour / 4)));
  return DEFAULT_SHIFT_WINDOWS[idx].key;
}

export function resolveIncidentDayKey(inc: WorkRecord): string {
  if (inc.dayKey) return inc.dayKey;
  const dt = new Date(inc.createdAt);
  return Number.isNaN(dt.getTime())
    ? new Date().toISOString().slice(0, 10)
    : dt.toISOString().slice(0, 10);
}

export function getIncidentBucketKey(inc: WorkRecord, granularity: TimeGranularity): string {
  return granularity === 'SHIFT_4H'
    ? resolveIncidentShiftWindow(inc)
    : resolveIncidentDayKey(inc);
}

function formatAgeShort(iso: string) {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function SocIncidentHeatmap({
  incidents,
  shiftWindows,
  timeBuckets7d,
  selection,
  onSelect,
  granularity,
  onGranularityChange,
  scope,
  onScopeChange,
  onOpenIncidentModal,
}: {
  incidents: WorkRecord[];
  shiftWindows?: { key: string; label: string; short: string; context: string }[];
  timeBuckets7d?: { dayKey: string; short: string; label: string; isToday: boolean }[];
  selection: SocHeatmapSelection;
  onSelect: (next: SocHeatmapSelection) => void;
  granularity: TimeGranularity;
  onGranularityChange: (next: TimeGranularity) => void;
  scope: IncidentScope;
  onScopeChange: (next: IncidentScope) => void;
  onOpenIncidentModal?: (ctx: SocHeatmapCellContext, focused?: WorkRecord) => void;
}) {
  const [hovered, setHovered] = useState<{
    severity: IncidentSeverity;
    bucketKey: string;
  } | null>(null);

  const buckets: SocTimeBucket[] = useMemo(() => {
    if (granularity === 'SHIFT_4H') {
      if (shiftWindows && shiftWindows.length) {
        return shiftWindows.map((w) => ({
          key: w.key,
          short: w.short,
          label: `${w.label}`,
          context: w.context,
        }));
      }
      return DEFAULT_SHIFT_WINDOWS;
    }

    if (timeBuckets7d && timeBuckets7d.length) {
      return timeBuckets7d.map((b) => ({
        key: b.dayKey,
        short: b.short,
        label: b.label,
        context: b.isToday ? 'Current 24h' : b.dayKey.slice(5),
      }));
    }

    return Array.from({ length: 7 }, (_, i) => {
      const daysAgo = 6 - i;
      const d = new Date(Date.now() - daysAgo * 86_400_000);
      const dayKey = d.toISOString().slice(0, 10);
      const weekday = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
      const monthDay = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
      return {
        key: dayKey,
        short: daysAgo === 0 ? 'Today' : weekday,
        label: daysAgo === 0 ? `Today (${monthDay})` : `${weekday} · ${monthDay}`,
        context: daysAgo === 0 ? 'Current 24h' : dayKey.slice(5),
      };
    });
  }, [granularity, shiftWindows, timeBuckets7d]);

  const scopedIncidents = useMemo(() => {
    if (scope === 'ACTIVE') {
      return incidents.filter((inc) => !CLOSED_STATUSES.has(inc.status));
    }
    return incidents;
  }, [incidents, scope]);

  const {
    cellMap,
    columnTotals,
    severityTotals,
    peakBucketKey,
    secondaryBucketKey,
    totalWeightedScore,
    maxCellCount,
  } = useMemo(() => {
    const map = new Map<
      string,
      {
        severity: IncidentSeverity;
        bucketKey: string;
        items: WorkRecord[];
        activeCount: number;
        weightedScore: number;
        avgMttr: number | null;
      }
    >();

    const weightBySev = new Map<IncidentSeverity, number>(
      SEVERITY_TIERS.map((t) => [t.key, t.weight])
    );

    for (const tier of SEVERITY_TIERS) {
      for (const bucket of buckets) {
        map.set(`${tier.key}::${bucket.key}`, {
          severity: tier.key,
          bucketKey: bucket.key,
          items: [],
          activeCount: 0,
          weightedScore: 0,
          avgMttr: null,
        });
      }
    }

    for (const inc of scopedIncidents) {
      const sev = resolveIncidentSeverity(inc);
      const bucketKey = getIncidentBucketKey(inc, granularity);
      const cell = map.get(`${sev}::${bucketKey}`);
      if (cell) {
        cell.items.push(inc);
        if (!CLOSED_STATUSES.has(inc.status)) {
          cell.activeCount += 1;
        }
        cell.weightedScore += weightBySev.get(sev) ?? 1;
      }
    }

    let maxCount = 0;
    for (const cell of map.values()) {
      if (cell.items.length > maxCount) maxCount = cell.items.length;
      const mttrs = cell.items
        .map((i) => i.mttrMinutes)
        .filter((v): v is number => Number.isFinite(v));
      cell.avgMttr = mttrs.length
        ? Math.round(mttrs.reduce((acc, v) => acc + v, 0) / mttrs.length)
        : null;
    }

    const colTotals = new Map<
      string,
      {
        bucket: SocTimeBucket;
        count: number;
        activeCount: number;
        criticalHighCount: number;
        weightedScore: number;
        items: WorkRecord[];
      }
    >();

    for (const bucket of buckets) {
      const colItems: WorkRecord[] = [];
      let weighted = 0;
      let activeCount = 0;
      let criticalHighCount = 0;

      for (const tier of SEVERITY_TIERS) {
        const cell = map.get(`${tier.key}::${bucket.key}`)!;
        colItems.push(...cell.items);
        weighted += cell.weightedScore;
        activeCount += cell.activeCount;
        if (tier.key === 'CRITICAL' || tier.key === 'HIGH') {
          criticalHighCount += cell.items.length;
        }
      }

      colTotals.set(bucket.key, {
        bucket,
        count: colItems.length,
        activeCount,
        criticalHighCount,
        weightedScore: weighted,
        items: colItems,
      });
    }

    const sevTotals = new Map<IncidentSeverity, { count: number; weightedScore: number; items: WorkRecord[] }>();
    for (const tier of SEVERITY_TIERS) {
      const items: WorkRecord[] = [];
      let weighted = 0;
      for (const bucket of buckets) {
        const cell = map.get(`${tier.key}::${bucket.key}`)!;
        items.push(...cell.items);
        weighted += cell.weightedScore;
      }
      sevTotals.set(tier.key, { count: items.length, weightedScore: weighted, items });
    }

    const rankedCols = Array.from(colTotals.values())
      .filter((c) => c.count > 0)
      .sort((a, b) => b.weightedScore - a.weightedScore || b.count - a.count);

    const totalWeight = rankedCols.reduce((sum, c) => sum + c.weightedScore, 0);

    return {
      cellMap: map,
      columnTotals: colTotals,
      severityTotals: sevTotals,
      peakBucketKey: rankedCols[0]?.bucket.key ?? null,
      secondaryBucketKey: rankedCols[1]?.bucket.key ?? null,
      totalWeightedScore: totalWeight,
      maxCellCount: maxCount,
    };
  }, [buckets, scopedIncidents, granularity]);

  const peakSummary = peakBucketKey ? columnTotals.get(peakBucketKey) ?? null : null;
  const secondarySummary = secondaryBucketKey ? columnTotals.get(secondaryBucketKey) ?? null : null;
  const peakSharePct =
    peakSummary && totalWeightedScore > 0
      ? Math.round((peakSummary.weightedScore / totalWeightedScore) * 100)
      : 0;

  // Resolve active inspector slice (hover takes temporary precedence over locked selection)
  const inspectorState = useMemo(() => {
    if (hovered) {
      const cell = cellMap.get(`${hovered.severity}::${hovered.bucketKey}`);
      const bucket = buckets.find((b) => b.key === hovered.bucketKey);
      const tier = SEVERITY_TIERS.find((t) => t.key === hovered.severity);
      if (cell && bucket && tier) {
        return {
          title: `${tier.code} ${tier.label} · ${bucket.label}`,
          subtitle: `${bucket.context} · Risk weight ${cell.weightedScore} pts${
            cell.avgMttr !== null ? ` · Avg MTTR ${cell.avgMttr}m` : ''
          }`,
          severity: tier.key,
          bucket,
          weightedScore: cell.weightedScore,
          items: cell.items,
        };
      }
    }

    if (selection?.kind === 'CELL') {
      const cell = cellMap.get(`${selection.severity}::${selection.bucketKey}`);
      const bucket = buckets.find((b) => b.key === selection.bucketKey);
      const tier = SEVERITY_TIERS.find((t) => t.key === selection.severity);
      if (cell && bucket && tier) {
        return {
          title: `${tier.code} ${tier.label} · ${bucket.label}`,
          subtitle: `${bucket.context} · Risk weight ${cell.weightedScore} pts${
            cell.avgMttr !== null ? ` · Avg MTTR ${cell.avgMttr}m` : ''
          }`,
          severity: tier.key,
          bucket,
          weightedScore: cell.weightedScore,
          items: cell.items,
        };
      }
    }

    if (selection?.kind === 'BUCKET') {
      const col = columnTotals.get(selection.bucketKey);
      if (col) {
        return {
          title: `Time window · ${col.bucket.label}`,
          subtitle: `${col.bucket.context} · ${col.criticalHighCount} critical/high · Weighted risk ${col.weightedScore} pts`,
          bucket: col.bucket,
          weightedScore: col.weightedScore,
          items: col.items,
        };
      }
    }

    if (selection?.kind === 'SEVERITY') {
      const tier = SEVERITY_TIERS.find((t) => t.key === selection.severity);
      const total = severityTotals.get(selection.severity);
      if (tier && total) {
        return {
          title: `${tier.code} ${tier.label} severity tier`,
          subtitle: `Across all ${buckets.length} time buckets · Weighted risk ${total.weightedScore} pts`,
          severity: tier.key,
          weightedScore: total.weightedScore,
          items: total.items,
        };
      }
    }

    return null;
  }, [hovered, selection, cellMap, buckets, columnTotals, severityTotals]);

  const getIntensityLevel = (count: number, weightedScore: number) => {
    if (count === 0) return 0;
    if (weightedScore >= 8 || count >= Math.max(2, maxCellCount)) return 3;
    if (weightedScore >= 4 || count >= 2) return 2;
    return 1;
  };

  return (
    <section className="panel soc-heatmap-panel">
      <div className="panel-head">
        <div>
          <h3>
            <Flame size={16} /> Incident severity &times; time heatmap
          </h3>
          <p>
            Plot security incidents across severity tiers and time intervals to pinpoint peak risk periods ·{' '}
            <span className="tabular-nums">{scopedIncidents.length}</span> incidents plotted
          </p>
        </div>

        <div className="heatmap-head-controls">
          <div className="seg-filter" role="tablist" aria-label="Time axis granularity">
            <button
              type="button"
              className={granularity === 'SHIFT_4H' ? 'active' : ''}
              onClick={() => {
                onGranularityChange('SHIFT_4H');
                onSelect(null);
              }}
            >
              4h Shifts
            </button>
            <button
              type="button"
              className={granularity === 'DAY_7D' ? 'active' : ''}
              onClick={() => {
                onGranularityChange('DAY_7D');
                onSelect(null);
              }}
            >
              7-Day Window
            </button>
          </div>

          <div className="seg-filter" role="tablist" aria-label="Incident status scope">
            <button
              type="button"
              className={scope === 'ALL' ? 'active' : ''}
              onClick={() => {
                onScopeChange('ALL');
                onSelect(null);
              }}
            >
              All ({incidents.length})
            </button>
            <button
              type="button"
              className={scope === 'ACTIVE' ? 'active' : ''}
              onClick={() => {
                onScopeChange('ACTIVE');
                onSelect(null);
              }}
            >
              Active
            </button>
          </div>

          {selection && (
            <button
              type="button"
              className="btn-inline"
              onClick={() => onSelect(null)}
              title="Clear heatmap selection"
            >
              <X size={12} /> Clear
            </button>
          )}
        </div>
      </div>

      {peakSummary && (
        <div className="soc-peak-strip">
          <div className="soc-peak-metrics">
            <span className="soc-peak-kicker">Peak risk period</span>
            <b className="tabular-nums">{peakSummary.bucket.label}</b>
            <span className="cat-meta-text tabular-nums">
              {peakSummary.bucket.context} · {peakSummary.count} incident{peakSummary.count === 1 ? '' : 's'} ({peakSummary.criticalHighCount} critical/high) ·{' '}
              {peakSummary.weightedScore} risk pts ({peakSharePct}% of window load)
              {secondarySummary
                ? ` · Next hotspot: ${secondarySummary.bucket.short} (${secondarySummary.weightedScore} pts)`
                : ''}
            </span>
          </div>
          <button
            type="button"
            className={`btn-inline ${
              selection?.kind === 'BUCKET' && selection.bucketKey === peakSummary.bucket.key
                ? 'primary'
                : ''
            }`}
            onClick={() =>
              onSelect(
                selection?.kind === 'BUCKET' && selection.bucketKey === peakSummary.bucket.key
                  ? null
                  : {
                      kind: 'BUCKET',
                      bucketKey: peakSummary.bucket.key,
                      granularity,
                    }
              )
            }
          >
            {selection?.kind === 'BUCKET' && selection.bucketKey === peakSummary.bucket.key
              ? 'Peak focused'
              : 'Focus peak period'}
          </button>
        </div>
      )}

      <div className="soc-heatmap-scroll">
        <div
          className="soc-heatmap-grid"
          style={{
            gridTemplateColumns: `118px repeat(${buckets.length}, minmax(88px, 1fr))`,
          }}
          role="grid"
          aria-label="SOC Incident severity versus time heatmap"
        >
          {SEVERITY_TIERS.map((tier) => {
            const sevSelected = selection?.kind === 'SEVERITY' && selection.severity === tier.key;
            const sevTotal = severityTotals.get(tier.key)?.count ?? 0;
            return (
              <div className="soc-heatmap-row-group" key={tier.key} role="row">
                <button
                  type="button"
                  aria-pressed={sevSelected}
                  className={`soc-sev-axis ${tier.key.toLowerCase()} ${sevSelected ? 'selected' : ''}`}
                  onClick={() =>
                    onSelect(
                      sevSelected
                        ? null
                        : { kind: 'SEVERITY', severity: tier.key, granularity }
                    )
                  }
                  title={`Filter to ${tier.label} incidents`}
                >
                  <span className="soc-sev-line">
                    <i className={`sev-dot-${tier.key.toLowerCase()}`} />
                    <b>{tier.label}</b>
                  </span>
                  <small className="tabular-nums">
                    {tier.code} · {sevTotal} inc
                  </small>
                </button>

                {buckets.map((bucket) => {
                  const cell = cellMap.get(`${tier.key}::${bucket.key}`)!;
                  const count = cell.items.length;
                  const level = getIntensityLevel(count, cell.weightedScore);
                  const isPeakCol = peakBucketKey === bucket.key;
                  const isSelected =
                    (selection?.kind === 'CELL' &&
                      selection.severity === tier.key &&
                      selection.bucketKey === bucket.key) ||
                    (selection?.kind === 'BUCKET' && selection.bucketKey === bucket.key) ||
                    sevSelected;

                  const isDimmed = Boolean(selection) && !isSelected;

                  return (
                    <button
                      key={`${tier.key}::${bucket.key}`}
                      type="button"
                      role="gridcell"
                      aria-pressed={
                        selection?.kind === 'CELL' &&
                        selection.severity === tier.key &&
                        selection.bucketKey === bucket.key
                      }
                      aria-label={`${tier.label} severity during ${bucket.label}: ${count} incident${
                        count === 1 ? '' : 's'
                      }, ${cell.activeCount} active, risk score ${cell.weightedScore}`}
                      className={`soc-heat-cell sev-${tier.key.toLowerCase()} level-${level} ${
                        isPeakCol && count > 0 ? 'in-peak-col' : ''
                      } ${isSelected ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}`}
                      onMouseEnter={() =>
                        setHovered({ severity: tier.key, bucketKey: bucket.key })
                      }
                      onMouseLeave={() => setHovered(null)}
                      onFocus={() =>
                        setHovered({ severity: tier.key, bucketKey: bucket.key })
                      }
                      onBlur={() => setHovered(null)}
                      onClick={() => {
                        const alreadyCell =
                          selection?.kind === 'CELL' &&
                          selection.severity === tier.key &&
                          selection.bucketKey === bucket.key;
                        onSelect(
                          alreadyCell
                            ? null
                            : {
                                kind: 'CELL',
                                severity: tier.key,
                                bucketKey: bucket.key,
                                granularity,
                              }
                        );
                        if (cell.items.length > 0 && onOpenIncidentModal) {
                          onOpenIncidentModal(
                            {
                              title: `${tier.code} ${tier.label} · ${bucket.label}`,
                              subtitle: `${bucket.context} · ${cell.items.length} incident${
                                cell.items.length === 1 ? '' : 's'
                              } · Risk weight ${cell.weightedScore} pts`,
                              severity: tier.key,
                              bucket,
                              weightedScore: cell.weightedScore,
                              incidents: cell.items,
                            },
                            cell.items[0]
                          );
                        }
                      }}
                    >
                      <strong className="tabular-nums">{count > 0 ? count : '0'}</strong>
                      <small className="tabular-nums">
                        {count === 0
                          ? 'Clear'
                          : cell.activeCount > 0
                          ? `${cell.activeCount} active`
                          : cell.avgMttr !== null
                          ? `${cell.avgMttr}m MTTR`
                          : 'Resolved'}
                      </small>
                    </button>
                  );
                })}
              </div>
            );
          })}

          <div className="soc-heatmap-row-group soc-x-header-row" role="row">
            <div className="soc-x-corner">
              <span>Severity &darr; / Time &rarr;</span>
            </div>
            {buckets.map((bucket) => {
              const col = columnTotals.get(bucket.key)!;
              const isPeak = peakBucketKey === bucket.key && col.count > 0;
              const isSelected =
                selection?.kind === 'BUCKET' && selection.bucketKey === bucket.key;
              return (
                <button
                  key={bucket.key}
                  type="button"
                  aria-pressed={isSelected}
                  className={`soc-time-col-btn ${isPeak ? 'is-peak' : ''} ${
                    isSelected ? 'selected' : ''
                  }`}
                  onClick={() =>
                    onSelect(
                      isSelected
                        ? null
                        : { kind: 'BUCKET', bucketKey: bucket.key, granularity }
                    )
                  }
                  title={`Filter all severities in ${bucket.label}`}
                >
                  <b className="tabular-nums">
                    {bucket.short}
                    {isPeak ? ' · Peak' : ''}
                  </b>
                  <small>{bucket.context}</small>
                  <span className="soc-col-score tabular-nums">
                    {col.count} inc · {col.weightedScore} pts
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="soc-heatmap-footer-bar">
        <div className="heatmap-band-bar soc-sev-chips" role="group" aria-label="Filter by incident severity">
          {SEVERITY_TIERS.map((tier) => {
            const active =
              selection?.kind === 'SEVERITY' && selection.severity === tier.key;
            const total = severityTotals.get(tier.key)?.count ?? 0;
            return (
              <button
                key={tier.key}
                type="button"
                aria-pressed={active}
                className={`band-chip ${active ? 'active' : ''}`}
                onClick={() =>
                  onSelect(
                    active
                      ? null
                      : { kind: 'SEVERITY', severity: tier.key, granularity }
                  )
                }
              >
                <i className={`sev-dot-${tier.key.toLowerCase()}`} />
                <span>{tier.label}</span>
                <strong className="tabular-nums">{total}</strong>
              </button>
            );
          })}
        </div>

        <div className="soc-intensity-legend" aria-label="Cell density scale">
          <span className="cat-meta-text">Heat intensity:</span>
          <span className="soc-legend-swatch level-0" title="0 incidents">0</span>
          <span className="soc-legend-swatch level-1" title="Low load">1</span>
          <span className="soc-legend-swatch level-2" title="Elevated load">2+</span>
          <span className="soc-legend-swatch level-3" title="Peak risk density">Peak</span>
        </div>
      </div>

      <div className="heatmap-inspector" aria-live="polite">
        {inspectorState ? (
          <div className="inspector-content">
            <div className="inspector-header">
              <div className="inspector-title">
                {inspectorState.severity && (
                  <span
                    className={`inspector-band sev-badge-${inspectorState.severity.toLowerCase()}`}
                  >
                    {inspectorState.severity}
                  </span>
                )}
                <b>{inspectorState.title}</b>
                <span className="cat-meta-text tabular-nums">{inspectorState.subtitle}</span>
              </div>
              <span className="cat-meta-text tabular-nums">
                {inspectorState.items.length} incident
                {inspectorState.items.length === 1 ? '' : 's'}
              </span>
            </div>

            {inspectorState.items.length ? (
              <div className="inspector-risk-list">
                {inspectorState.items.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    className="inspector-risk-item inspector-risk-btn"
                    onClick={() =>
                      onOpenIncidentModal?.(
                        {
                          title: inspectorState.title,
                          subtitle: inspectorState.subtitle,
                          severity: resolveIncidentSeverity(inc),
                          bucket: inspectorState.bucket,
                          weightedScore: inspectorState.weightedScore,
                          incidents: inspectorState.items,
                        },
                        inc
                      )
                    }
                  >
                    <span className="record-key tabular-nums">{inc.recordKey}</span>
                    <span className="inspector-risk-name">{inc.title}</span>
                    <span className="cat-meta-text tabular-nums">
                      {inc.service || 'Security'} · {inc.status.replaceAll('_', ' ').toLowerCase()} ·{' '}
                      {inc.mttrMinutes ? `${inc.mttrMinutes}m MTTR` : formatAgeShort(inc.createdAt)}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="cat-meta-text">
                No security incidents recorded in this severity and time window.
              </div>
            )}
          </div>
        ) : (
          <div className="inspector-empty">
            Hover or click any severity-time cell or column header to inspect peak risk windows and matching incidents.
          </div>
        )}
      </div>
    </section>
  );
}
