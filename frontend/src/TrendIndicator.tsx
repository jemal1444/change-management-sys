import { ArrowDown, ArrowUp, Minus } from 'lucide-react';

export function calcPctDelta(current: number, previous: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return 0;
  if (previous === 0) {
    return current === 0 ? 0 : 100;
  }
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  return Math.round(pct * 10) / 10;
}

export function TrendIndicator({
  changePct,
  higherIsBetter = true,
  period = 'vs last period',
  compact = false,
}: {
  changePct: number;
  higherIsBetter?: boolean;
  period?: string;
  compact?: boolean;
}) {
  const rounded = Math.round(changePct * 10) / 10;
  const isFlat = Math.abs(rounded) < 0.05;
  const isUp = rounded > 0;
  const isPositive = isFlat ? null : higherIsBetter ? isUp : !isUp;
  const toneClass = isFlat ? 'flat' : isPositive ? 'good' : 'bad';
  const sign = isUp ? '+' : '';

  if (compact) {
    return (
      <span
        className={`trend-inline ${toneClass} tabular-nums`}
        aria-label={`${sign}${rounded.toFixed(1)}% ${period}`}
      >
        {isFlat ? (
          <Minus size={10} strokeWidth={2.5} aria-hidden="true" />
        ) : isUp ? (
          <ArrowUp size={10} strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <ArrowDown size={10} strokeWidth={2.5} aria-hidden="true" />
        )}
        {Math.abs(rounded).toFixed(1)}%
      </span>
    );
  }

  return (
    <div
      className="insight-trend"
      aria-label={`${sign}${rounded.toFixed(1)}% ${period}`}
    >
      <span className={`trend-delta ${toneClass} tabular-nums`}>
        {isFlat ? (
          <Minus size={11} strokeWidth={2.5} aria-hidden="true" />
        ) : isUp ? (
          <ArrowUp size={11} strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <ArrowDown size={11} strokeWidth={2.5} aria-hidden="true" />
        )}
        {sign}
        {rounded.toFixed(1)}%
      </span>
      <span className="trend-period">{period}</span>
    </div>
  );
}
