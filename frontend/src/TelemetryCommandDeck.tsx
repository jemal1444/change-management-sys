import { useId, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  LockKeyhole,
  Network,
  Radar,
  Server,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import { TrendIndicator } from './TrendIndicator';

export interface OverviewMetric {
  label: string;
  value: string | number;
  deltaPct: number;
  higherIsBetter?: boolean;
}

export interface BreakdownSlice {
  name: string;
  value: number;
  color: string;
  filterKey?: string;
}

export interface ActivityFeedItem {
  id: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  subtitle: string;
  timestamp: string;
  onClick?: () => void;
}

export interface TopologyNode {
  id: string;
  label: string;
  sub: string;
  x: number;
  y: number;
  count: number;
  status: 'alert' | 'warn' | 'nominal';
  scopeKey: string;
}

export interface InfraDomainCard {
  id: string;
  title: string;
  subtitle: string;
  icon: 'endpoints' | 'database' | 'network' | 'cloud' | 'server' | 'shield';
  primaryLabel: string;
  primaryValue: string | number;
  secondaryLabel: string;
  secondaryValue: string | number;
  sparkData: { t: string; v: number }[];
  onClick?: () => void;
}

export interface EngineStageItem {
  id: string;
  label: string;
  meta: string;
  active?: boolean;
  onClick?: () => void;
}

export interface VectorBarItem {
  name: string;
  pct: number;
  valueText: string;
  color: string;
}

export interface ComplianceRingItem {
  label: string;
  subLabel: string;
  pct: number;
  color: string;
  onClick?: () => void;
}

export interface TelemetryCommandDeckProps {
  overviewTitle: string;
  overviewSubtitle: string;
  overviewSpark: { label: string; value: number }[];
  overviewSparkColor?: string;
  overviewMetrics: [OverviewMetric, OverviewMetric, OverviewMetric, OverviewMetric];
  breakdownTitle: string;
  breakdownSubtitle: string;
  breakdownTotal: string | number;
  breakdownTotalLabel?: string;
  breakdownSlices: BreakdownSlice[];
  onSelectBreakdown?: (filterKey?: string) => void;
  feedTitle: string;
  feedSubtitle: string;
  feedItems: ActivityFeedItem[];
  hubTitle: string;
  hubSubtitle: string;
  hubScopes: { key: string; label: string }[];
  selectedScope: string;
  onSelectScope: (scope: string) => void;
  hubCenterHeadline: string;
  hubCenterSubline: string;
  hubCenterTone?: 'nominal' | 'warn' | 'alert';
  topologyNodes: TopologyNode[];
  infraCards: [InfraDomainCard, InfraDomainCard, InfraDomainCard];
  engineTitle: string;
  engineSubtitle: string;
  engineProgressLabel: string;
  engineProgressPct: number;
  engineStages: EngineStageItem[];
  vectorsTitle: string;
  vectorsSubtitle: string;
  vectors: VectorBarItem[];
  complianceTitle: string;
  complianceSubtitle: string;
  complianceRings: ComplianceRingItem[];
  complianceActionLabel: string;
  onComplianceAction: () => void;
}

const DARK_MINI_TOOLTIP = {
  backgroundColor: '#0b1322',
  border: '1px solid #243957',
  borderRadius: 7,
  fontSize: 10,
  color: '#e2e8f0',
  padding: '5px 8px',
};

function renderInfraIcon(icon: InfraDomainCard['icon']) {
  switch (icon) {
    case 'database':
      return <Database size={16} />;
    case 'network':
      return <Network size={16} />;
    case 'cloud':
      return <Globe size={16} />;
    case 'server':
      return <Server size={16} />;
    case 'shield':
      return <Shield size={16} />;
    default:
      return <Cpu size={16} />;
  }
}

function MiniComplianceRing({
  pct,
  color,
  label,
}: {
  pct: number;
  color: string;
  label: string;
}) {
  const size = 50;
  const stroke = 4.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;

  return (
    <div className="cmd-comp-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#162338"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="cmd-comp-ring-val tabular-nums">{label}</span>
    </div>
  );
}

export function TelemetryCommandDeck(props: TelemetryCommandDeckProps) {
  const uid = useId().replaceAll(':', '');
  const sparkGradId = `spark-${uid}`;
  const infraGradId = `infra-${uid}`;
  const sparkStroke = props.overviewSparkColor || '#f43f5e';

  const visibleNodes = useMemo(
    () =>
      props.selectedScope === 'ALL'
        ? props.topologyNodes
        : props.topologyNodes.map((n) => ({
            ...n,
            dimmed: n.scopeKey !== props.selectedScope,
          })),
    [props.topologyNodes, props.selectedScope]
  );

  const hubTone = props.hubCenterTone || 'nominal';

  return (
    <div className="cmd-deck-3col">
      {/* LEFT TELEMETRY COLUMN */}
      <div className="cmd-deck-col">
        {/* 1. Overview Sparkline + 4-Metric Strip */}
        <section className="cmd-card">
          <div className="cmd-card-head">
            <div>
              <h3>{props.overviewTitle}</h3>
              <p>{props.overviewSubtitle}</p>
            </div>
            <Activity size={14} className="cmd-head-icon" />
          </div>
          <div className="cmd-spark-wrap">
            <ResponsiveContainer width="100%" height={78}>
              <AreaChart data={props.overviewSpark} margin={{ top: 6, right: 6, left: 6, bottom: 0 }}>
                <defs>
                  <linearGradient id={sparkGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={sparkStroke} stopOpacity={0.38} />
                    <stop offset="95%" stopColor={sparkStroke} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" hide />
                <Tooltip contentStyle={DARK_MINI_TOOLTIP} />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={sparkStroke}
                  strokeWidth={2}
                  fill={`url(#${sparkGradId})`}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="cmd-overview-4">
            {props.overviewMetrics.map((m) => (
              <div className="cmd-ov-cell" key={m.label}>
                <span className="cmd-ov-lbl">{m.label}</span>
                <strong className="cmd-ov-val tabular-nums">{m.value}</strong>
                <TrendIndicator
                  compact
                  changePct={m.deltaPct}
                  higherIsBetter={m.higherIsBetter ?? true}
                  period="vs prev"
                />
              </div>
            ))}
          </div>
        </section>

        {/* 2. Active Breakdown Donut */}
        <section className="cmd-card">
          <div className="cmd-card-head">
            <div>
              <h3>{props.breakdownTitle}</h3>
              <p>{props.breakdownSubtitle}</p>
            </div>
            <span className="cmd-nominal-badge">
              <CheckCircle2 size={13} />
            </span>
          </div>
          <div className="cmd-donut-split">
            <div className="cmd-donut-ring-box">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={props.breakdownSlices}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={38}
                    outerRadius={54}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {props.breakdownSlices.map((s) => (
                      <Cell key={s.name} fill={s.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="cmd-donut-center">
                <strong className="tabular-nums">{props.breakdownTotal}</strong>
                <small>{props.breakdownTotalLabel || 'TOTAL'}</small>
              </div>
            </div>
            <div className="cmd-breakdown-legend">
              {props.breakdownSlices.map((s) => (
                <button
                  type="button"
                  key={s.name}
                  className="cmd-breakdown-row"
                  onClick={() => props.onSelectBreakdown?.(s.filterKey)}
                >
                  <span className="cmd-br-name">
                    <i style={{ background: s.color }} />
                    {s.name}
                  </span>
                  <b className="tabular-nums">{s.value}</b>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Live Activity Feed */}
        <section className="cmd-card cmd-card-grow">
          <div className="cmd-card-head">
            <div>
              <h3>{props.feedTitle}</h3>
              <p>{props.feedSubtitle}</p>
            </div>
            <span className="cmd-nominal-badge">
              <CheckCircle2 size={13} />
            </span>
          </div>
          <div className="cmd-feed-list">
            {props.feedItems.length ? (
              props.feedItems.slice(0, 5).map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="cmd-feed-row"
                  onClick={item.onClick}
                >
                  <span className={`cmd-sev-tag ${item.severity.toLowerCase()}`}>
                    {item.severity}
                  </span>
                  <div className="cmd-feed-copy">
                    <b>{item.title}</b>
                    <small>{item.subtitle}</small>
                  </div>
                  <span className="cmd-feed-time tabular-nums">{item.timestamp}</span>
                </button>
              ))
            ) : (
              <div className="cmd-empty-note">All tracked items in this queue are nominal.</div>
            )}
          </div>
        </section>
      </div>

      {/* CENTER DOMINANT TOPOLOGY & INFRASTRUCTURE COLUMN */}
      <div className="cmd-deck-center">
        {/* Upper Center Hero: Banking Infrastructure Topology & Protection Core */}
        <section className="cmd-card cmd-topology-hub">
          <div className="cmd-card-head">
            <div>
              <h3>{props.hubTitle}</h3>
              <p>{props.hubSubtitle}</p>
            </div>
            <select
              className="cmd-scope-select"
              aria-label="Filter topology scope"
              value={props.selectedScope}
              onChange={(e) => props.onSelectScope(e.target.value)}
            >
              {props.hubScopes.map((sc) => (
                <option key={sc.key} value={sc.key}>
                  {sc.label}
                </option>
              ))}
            </select>
          </div>

          <div className="cmd-topo-canvas">
            <svg
              viewBox="0 0 640 310"
              className="cmd-topo-svg"
              role="img"
              aria-label={props.hubTitle}
            >
              <defs>
                <radialGradient id={`glow-${uid}`} cx="50%" cy="54%" r="48%">
                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.28" />
                  <stop offset="55%" stopColor="#0284c7" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#070e1c" stopOpacity="0" />
                </radialGradient>
                <pattern id={`dots-${uid}`} width="16" height="16" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1" fill="#172b47" />
                </pattern>
              </defs>

              <rect width="640" height="310" fill={`url(#dots-${uid})`} opacity="0.7" />
              <ellipse cx="320" cy="175" rx="260" ry="130" fill={`url(#glow-${uid})`} />

              {/* Subtle Orbit Rings */}
              <circle
                cx="320"
                cy="168"
                r="116"
                fill="none"
                stroke="#183153"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
              <circle cx="320" cy="168" r="78" fill="none" stroke="#1d446f" strokeWidth="1" />

              {/* Telemetry Circuit Traces from Nodes to Shield Core */}
              {visibleNodes.map((n: TopologyNode & { dimmed?: boolean }) => {
                const traceColor =
                  n.status === 'alert'
                    ? '#f43f5e'
                    : n.status === 'warn'
                    ? '#f59e0b'
                    : '#22d3ee';
                return (
                  <g key={`trace-${n.id}`} opacity={n.dimmed ? 0.22 : 0.9}>
                    <path
                      d={`M ${n.x} ${n.y} Q ${(n.x + 320) / 2} ${n.y < 168 ? 140 : 200} 320 168`}
                      fill="none"
                      stroke={traceColor}
                      strokeWidth={n.status === 'nominal' ? '1.3' : '1.8'}
                      strokeOpacity="0.55"
                    />
                    <circle cx={n.x} cy={n.y} r="4.5" fill={traceColor} />
                  </g>
                );
              })}

              {/* Central Illuminated Protection Shield */}
              <g transform="translate(320, 168)">
                <circle r="60" fill="#071222" stroke="#22d3ee" strokeWidth="1.5" strokeOpacity="0.55" />
                <circle r="50" fill="#0b1d36" stroke="#38bdf8" strokeWidth="2.2" />
                <path
                  d="M 0 -33 L 26 -22 L 26 2 C 26 19 14 31 0 36 C -14 31 -26 19 -26 2 L -26 -22 Z"
                  fill="#0e2a4a"
                  stroke="#38bdf8"
                  strokeWidth="2.4"
                />
                <rect x="-8" y="-2" width="16" height="14" rx="2.5" fill="#7dd3fc" />
                <path
                  d="M -5 -2 V -8 A 5 5 0 0 1 5 -8 V -2"
                  fill="none"
                  stroke="#7dd3fc"
                  strokeWidth="2.4"
                />
              </g>
            </svg>

            {/* Interactive Node Cards Positioned Over Topology */}
            {visibleNodes.map((n: TopologyNode & { dimmed?: boolean }) => (
              <button
                type="button"
                key={n.id}
                onClick={() =>
                  props.onSelectScope(props.selectedScope === n.scopeKey ? 'ALL' : n.scopeKey)
                }
                className={`cmd-topo-node status-${n.status} ${
                  props.selectedScope === n.scopeKey ? 'selected' : ''
                } ${n.dimmed ? 'dimmed' : ''}`}
                style={{
                  left: `${(n.x / 640) * 100}%`,
                  top: `${(n.y / 310) * 100}%`,
                }}
              >
                <span className="cmd-node-marker">
                  {n.status === 'nominal' ? (
                    <ShieldCheck size={12} />
                  ) : (
                    <AlertTriangle size={12} />
                  )}
                </span>
                <div className="cmd-node-copy">
                  <b>{n.label}</b>
                  <small className="tabular-nums">
                    {n.count} {n.sub}
                  </small>
                </div>
              </button>
            ))}

            {/* Center Status Readout Pill */}
            <div className={`cmd-hub-status tone-${hubTone}`}>
              <b>{props.hubCenterHeadline}</b>
              <small>{props.hubCenterSubline}</small>
            </div>
          </div>
        </section>

        {/* Bottom Center: 3 Domain Status Cards */}
        <div className="cmd-infra-3grid">
          {props.infraCards.map((card) => (
            <button
              type="button"
              key={card.id}
              className="cmd-card cmd-infra-card"
              onClick={card.onClick}
            >
              <div className="cmd-infra-top">
                <div className="cmd-infra-title-wrap">
                  <span className="cmd-infra-icon">{renderInfraIcon(card.icon)}</span>
                  <div>
                    <b>{card.title}</b>
                    <small>{card.subtitle}</small>
                  </div>
                </div>
                <span className="cmd-nominal-badge">
                  <CheckCircle2 size={13} />
                </span>
              </div>

              <div className="cmd-infra-metrics">
                <div className="cmd-infra-pri">
                  <small>{card.primaryLabel}</small>
                  <strong className="tabular-nums">{card.primaryValue}</strong>
                </div>
                <div className="cmd-infra-sec">
                  <small>{card.secondaryLabel}</small>
                  <strong className="tabular-nums">{card.secondaryValue}</strong>
                </div>
              </div>

              <div className="cmd-infra-spark">
                <ResponsiveContainer width="100%" height={42}>
                  <AreaChart data={card.sparkData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id={`${infraGradId}-${card.id}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <Area
                      type="monotone"
                      dataKey="v"
                      stroke="#22d3ee"
                      strokeWidth={1.6}
                      fill={`url(#${infraGradId}-${card.id})`}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* RIGHT GOVERNANCE & COMPLIANCE COLUMN */}
      <div className="cmd-deck-col">
        {/* 1. Workflow Governance Engine */}
        <section className="cmd-card">
          <div className="cmd-card-head">
            <div>
              <h3>{props.engineTitle}</h3>
              <p>{props.engineSubtitle}</p>
            </div>
            <Radar size={14} className="cmd-head-icon" />
          </div>

          <div className="cmd-engine-body">
            <div className="cmd-engine-emblem" aria-hidden="true">
              <svg viewBox="0 0 110 110" width="96" height="96">
                <circle cx="55" cy="55" r="46" fill="none" stroke="#183254" strokeWidth="1" strokeDasharray="3 4" />
                <circle cx="55" cy="55" r="32" fill="#091526" stroke="#22d3ee" strokeWidth="1.4" strokeOpacity="0.6" />
                <polygon
                  points="55,14 91,35 91,75 55,96 19,75 19,35"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.1"
                  strokeOpacity="0.45"
                />
                <circle cx="55" cy="14" r="3" fill="#22d3ee" />
                <circle cx="91" cy="35" r="3" fill="#38bdf8" />
                <circle cx="91" cy="75" r="3" fill="#10b981" />
                <circle cx="55" cy="96" r="3" fill="#22d3ee" />
                <circle cx="19" cy="75" r="3" fill="#38bdf8" />
                <circle cx="19" cy="35" r="3" fill="#10b981" />
                <path
                  d="M 55 34 L 71 42 L 71 57 C 71 67 64 74 55 78 C 46 74 39 67 39 57 L 39 42 Z"
                  fill="#0f294a"
                  stroke="#38bdf8"
                  strokeWidth="1.6"
                />
                <path d="M 48 56 L 53 61 L 63 50" fill="none" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>

            <div className="cmd-engine-stages">
              {props.engineStages.slice(0, 4).map((st) => (
                <button
                  type="button"
                  key={st.id}
                  className={`cmd-engine-stage ${st.active ? 'active' : ''}`}
                  onClick={st.onClick}
                >
                  <span className="cmd-engine-dot">
                    <Check size={10} />
                  </span>
                  <div>
                    <b>{st.label}</b>
                    <small className="tabular-nums">{st.meta}</small>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="cmd-engine-progress">
            <div className="cmd-ep-row">
              <span>{props.engineProgressLabel}</span>
              <b className="tabular-nums">{Math.round(props.engineProgressPct)}%</b>
            </div>
            <div className="progress-track">
              <span
                className="bar-cyan"
                style={{ width: `${Math.max(6, Math.min(100, props.engineProgressPct))}%` }}
              />
            </div>
          </div>
        </section>

        {/* 2. Top Drivers / Categories Bars */}
        <section className="cmd-card">
          <div className="cmd-card-head">
            <div>
              <h3>{props.vectorsTitle}</h3>
              <p>{props.vectorsSubtitle}</p>
            </div>
            <LockKeyhole size={14} className="cmd-head-icon" />
          </div>
          <div className="cmd-vector-list">
            {props.vectors.map((v) => (
              <div className="cmd-vector-row" key={v.name}>
                <span className="cmd-vec-label">{v.name}</span>
                <div className="cmd-vec-track">
                  <span
                    style={{
                      width: `${Math.max(6, Math.min(100, v.pct))}%`,
                      background: v.color,
                    }}
                  />
                </div>
                <b className="cmd-vec-val tabular-nums">{v.valueText}</b>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Compliance & Control Status Rings */}
        <section className="cmd-card cmd-card-grow">
          <div className="cmd-card-head">
            <div>
              <h3>{props.complianceTitle}</h3>
              <p>{props.complianceSubtitle}</p>
            </div>
            <span className="cmd-nominal-badge">
              <CheckCircle2 size={13} />
            </span>
          </div>
          <div className="cmd-compliance-4">
            {props.complianceRings.slice(0, 4).map((ring) => (
              <button
                type="button"
                key={ring.label}
                className="cmd-comp-item"
                onClick={ring.onClick}
              >
                <MiniComplianceRing
                  pct={ring.pct}
                  color={ring.color}
                  label={`${Math.round(ring.pct)}%`}
                />
                <b>{ring.label}</b>
                <small>{ring.subLabel}</small>
              </button>
            ))}
          </div>
          <div className="cmd-compliance-foot">
            <button type="button" className="cmd-comp-btn" onClick={props.onComplianceAction}>
              {props.complianceActionLabel}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
