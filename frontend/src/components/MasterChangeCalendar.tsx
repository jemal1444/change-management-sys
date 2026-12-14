import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Flame,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  checkCalendarWindow,
  type CalendarWindowCheckResult,
  type MasterCalendarWindow,
  type MasterChangeCalendarData,
} from '../changeApi';

function getDayFreezeBadges(date: Date): { code: string; label: string; tone: 'critical' | 'warn' }[] {
  const badges: { code: string; label: string; tone: 'critical' | 'warn' }[] = [];
  const d = date.getUTCDate();
  const m = date.getUTCMonth();
  const y = date.getUTCFullYear();
  const lastDayOfMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

  if ((m === 11 && d >= 29) || (m === 0 && d <= 3)) {
    badges.push({ code: 'BLK-YEC', label: 'Year-End Blackout', tone: 'critical' });
  }
  if (d >= 25 && d <= 28) {
    badges.push({ code: 'BLK-SAL', label: 'Payroll Peak Freeze', tone: 'critical' });
  }
  if (d >= lastDayOfMonth - 1) {
    badges.push({ code: 'BLK-MEC', label: 'Month-End Close', tone: 'warn' });
  }
  if (date.getUTCDay() === 0) {
    badges.push({ code: 'BLK-DR', label: 'DR Window 02–06Z', tone: 'warn' });
  }
  return badges;
}

function addDaysUtc(base: Date, days: number): Date {
  const dt = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days, 0, 0, 0, 0));
  return dt;
}

function formatUtcHhMm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}Z`;
}

export function MasterChangeCalendar({
  calendar,
  busy,
  onSelectChange,
  onRescheduleChange,
  onOpenNewRfc,
}: {
  calendar: MasterChangeCalendarData | undefined;
  busy: boolean;
  onSelectChange: (id: string) => void;
  onRescheduleChange: (id: string, start: string, end: string, overrideReason?: string) => Promise<void>;
  onOpenNewRfc: () => void;
}) {
  const [weekOffsetDays, setWeekOffsetDays] = useState(0);
  const [filterMode, setFilterMode] = useState<'ALL' | 'CORE_ONLY' | 'CONFLICTS' | 'SCHEDULED'>('ALL');
  const [simType, setSimType] = useState('CORE_BANKING');
  const [simService, setSimService] = useState('Core Banking');
  const [simSystem, setSimSystem] = useState('CBS Oracle Cluster');
  const [simStart, setSimStart] = useState(() => {
    const first = calendar?.windows?.[0]?.plannedStart;
    return first ? first.slice(0, 16) : new Date(Date.now() + 48 * 3600_000).toISOString().slice(0, 16);
  });
  const [simEnd, setSimEnd] = useState(() => {
    const firstEnd = calendar?.windows?.[0]?.plannedEnd;
    return firstEnd ? firstEnd.slice(0, 16) : new Date(Date.now() + 50 * 3600_000).toISOString().slice(0, 16);
  });
  const [simResult, setSimResult] = useState<CalendarWindowCheckResult | null>(null);
  const [simBusy, setSimBusy] = useState(false);

  const [rescheduleTarget, setRescheduleTarget] = useState<MasterCalendarWindow | null>(null);
  const [newStartInput, setNewStartInput] = useState('');
  const [newEndInput, setNewEndInput] = useState('');
  const [overrideNote, setOverrideNote] = useState('');

  const anchorStart = useMemo(() => {
    const now = new Date();
    return addDaysUtc(now, -1 + weekOffsetDays);
  }, [weekOffsetDays]);

  const calendarDays = useMemo(() => {
    return Array.from({ length: 14 }, (_, idx) => {
      const date = addDaysUtc(anchorStart, idx);
      const isoDay = date.toISOString().slice(0, 10);
      return {
        date,
        isoDay,
        dayNum: date.getUTCDate(),
        monthShort: date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
        weekdayShort: date.toLocaleString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        isToday: isoDay === new Date().toISOString().slice(0, 10),
        freezes: getDayFreezeBadges(date),
      };
    });
  }, [anchorStart]);

  const filteredWindows = useMemo(() => {
    const all = calendar?.windows || [];
    return all.filter((w) => {
      if (filterMode === 'CORE_ONLY') return w.isCoreBanking;
      if (filterMode === 'CONFLICTS') return w.conflictCount > 0;
      if (filterMode === 'SCHEDULED') {
        return ['SCHEDULED', 'APPROVED', 'IMPLEMENTING', 'READY_FOR_IMPL'].includes(w.status);
      }
      return true;
    });
  }, [calendar, filterMode]);

  const windowsByDay = useMemo(() => {
    const map = new Map<string, MasterCalendarWindow[]>();
    for (const w of filteredWindows) {
      const key = w.plannedStart.slice(0, 10);
      const list = map.get(key) || [];
      list.push(w);
      map.set(key, list);
    }
    return map;
  }, [filteredWindows]);

  if (!calendar) {
    return (
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Master Change Calendar</h3>
            <p>Loading planned maintenance windows, banking blackouts &amp; conflict detector...</p>
          </div>
        </div>
      </section>
    );
  }

  const runWindowSimulation = async () => {
    if (!simStart || !simEnd) return;
    setSimBusy(true);
    try {
      const res = await checkCalendarWindow({
        plannedStart: new Date(simStart).toISOString(),
        plannedEnd: new Date(simEnd).toISOString(),
        changeType: simType,
        businessService: simService,
        affectedSystem: simSystem,
      });
      setSimResult(res);
    } catch (err: any) {
      setSimResult({
        clear: false,
        blocking: true,
        freeze: null,
        conflicts: [],
        message: err?.message || 'Unable to check window.',
      });
    } finally {
      setSimBusy(false);
    }
  };

  const handleQuickShiftResolve = async (changeId: string, currentStart: string, currentEnd: string) => {
    const s = new Date(new Date(currentStart).getTime() + 4 * 3600_000);
    const e = new Date(new Date(currentEnd).getTime() + 4 * 3600_000);
    // Keep outside EOD 22:00-00:30 UTC
    if (s.getUTCHours() >= 21 || s.getUTCHours() < 1) {
      s.setUTCDate(s.getUTCDate() + 1);
      s.setUTCHours(9, 0, 0, 0);
      e.setTime(s.getTime() + 2 * 3600_000);
    }
    await onRescheduleChange(changeId, s.toISOString(), e.toISOString());
  };

  const openRescheduleDrawer = (w: MasterCalendarWindow) => {
    setRescheduleTarget(w);
    setNewStartInput(w.plannedStart.slice(0, 16));
    setNewEndInput(w.plannedEnd.slice(0, 16));
    setOverrideNote('');
  };

  const submitReschedule = async () => {
    if (!rescheduleTarget || !newStartInput || !newEndInput) return;
    await onRescheduleChange(
      rescheduleTarget.id,
      new Date(newStartInput).toISOString(),
      new Date(newEndInput).toISOString(),
      overrideNote.trim() || undefined
    );
    setRescheduleTarget(null);
  };

  return (
    <div className="cat-stack">
      {/* KPI Summary Strip */}
      <div className="insight-grid">
        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <CalendarDays size={18} />
          </div>
          <div className="insight-label">Planned Maintenance Windows</div>
          <div className="insight-value tabular-nums">{calendar.summary.totalWindows}</div>
          <div className="insight-detail">Across Core, Digital, Switch &amp; Infra</div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <Database size={18} />
          </div>
          <div className="insight-label">Core Banking &amp; Tier-0 Windows</div>
          <div className="insight-value tabular-nums">{calendar.summary.coreBankingWindows}</div>
          <div className="insight-detail">CBS, Oracle RAC, SWIFT &amp; Switch</div>
        </div>

        <div className="insight-card static-card">
          <div className={`insight-icon ${calendar.summary.activeConflicts > 0 ? 'red' : 'green'}`}>
            <Flame size={18} />
          </div>
          <div className="insight-label">Concurrent Change Conflicts</div>
          <div className="insight-value tabular-nums">{calendar.summary.activeConflicts}</div>
          <div className="insight-detail tabular-nums">
            {calendar.summary.concurrentCoreConflicts} Core Banking concurrency · {calendar.summary.criticalConflicts} Critical
          </div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <Lock size={18} />
          </div>
          <div className="insight-label">Protected Blackout Policies</div>
          <div className="insight-value tabular-nums">{calendar.summary.freezeWindowCount}</div>
          <div className="insight-detail">Daily EOD 22:00–00:30 UTC · Payroll · DR</div>
        </div>
      </div>

      {/* Live Conflict Detection Banner */}
      {calendar.conflicts.length > 0 ? (
        <section className="panel master-cal-conflict-panel">
          <div className="panel-head">
            <div>
              <h3>
                <ShieldAlert size={17} /> Active Core Banking &amp; Maintenance Window Conflicts ({calendar.conflicts.length})
              </h3>
              <p>
                Automated collision engine flags concurrent Core Banking modifications, overlapping CIs, freeze collisions, and &lt;60m dependency buffers.
              </p>
            </div>
          </div>
          <div className="master-cal-conflict-list">
            {calendar.conflicts.map((cf) => {
              const secWin = cf.secondaryChangeId
                ? calendar.windows.find((w) => w.id === cf.secondaryChangeId)
                : null;
              return (
                <div key={cf.id} className={`master-cal-conflict-row severity-${cf.severity.toLowerCase()}`}>
                  <div className="master-cal-conflict-main">
                    <div className="compact-title-line">
                      <span className={`risk-badge ${cf.severity === 'CRITICAL' ? 'critical' : cf.severity === 'HIGH' ? 'high' : 'medium'}`}>
                        {cf.severity} · {cf.type.replace(/_/g, ' ')}
                      </span>
                      <span className="record-key tabular-nums">{cf.primaryChangeKey}</span>
                      {cf.secondaryChangeKey && (
                        <>
                          <span className="cat-meta-text">vs</span>
                          <span className="record-key tabular-nums">{cf.secondaryChangeKey}</span>
                        </>
                      )}
                    </div>
                    <p className="master-cal-conflict-msg">{cf.message}</p>
                    <div className="cat-meta-text tabular-nums">
                      Scope: {cf.systemScope} · Overlap Window: {new Date(cf.windowStart).toISOString().slice(0, 16).replace('T', ' ')} UTC
                    </div>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn-inline"
                      onClick={() => onSelectChange(cf.primaryChangeId)}
                    >
                      Inspect {cf.primaryChangeKey}
                    </button>
                    {secWin && ['APPROVED', 'SCHEDULED'].includes(secWin.status) && (
                      <button
                        type="button"
                        className="btn-inline primary"
                        disabled={busy}
                        onClick={() => handleQuickShiftResolve(secWin.id, secWin.plannedStart, secWin.plannedEnd)}
                      >
                        <RefreshCw size={13} /> Shift {secWin.changeKey} +4h
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="freeze-check-banner ok">
          <CheckCircle2 size={16} />
          <span>Master Change Calendar Clear: Zero concurrent Core Banking, shared-CI, or banking freeze collisions detected.</span>
        </div>
      )}

      {/* 14-Day Master Calendar Matrix */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <CalendarClock size={16} /> Master Change Calendar — Planned Windows, Blackouts &amp; Conflicts (UTC / EAT)
            </h3>
            <p>
              Daily Core Banking EOD Settlement Freeze active every day <b>22:00–00:30 UTC (01:00–03:30 EAT)</b>. Click any maintenance event to inspect or reschedule.
            </p>
          </div>
          <div className="row-actions" style={{ flexWrap: 'wrap' }}>
            <div className="seg-filter" role="tablist" aria-label="Filter calendar">
              {(
                [
                  { id: 'ALL', label: `All (${calendar.windows.length})` },
                  { id: 'CORE_ONLY', label: `Core Banking (${calendar.summary.coreBankingWindows})` },
                  { id: 'CONFLICTS', label: `Conflicts (${calendar.conflicts.length})` },
                  { id: 'SCHEDULED', label: 'Scheduled / Active' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={filterMode === tab.id ? 'active' : ''}
                  onClick={() => setFilterMode(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="row-actions">
              <button type="button" className="btn-inline" onClick={() => setWeekOffsetDays((d) => d - 7)}>
                <ChevronLeft size={14} /> -7d
              </button>
              <button type="button" className="btn-inline" onClick={() => setWeekOffsetDays(0)}>
                Today
              </button>
              <button type="button" className="btn-inline" onClick={() => setWeekOffsetDays((d) => d + 7)}>
                +7d <ChevronRight size={14} />
              </button>
            </div>
            <button type="button" className="btn-primary" onClick={onOpenNewRfc}>
              <Plus size={14} /> Schedule New RFC
            </button>
          </div>
        </div>

        <div className="master-cal-legend">
          <span className="cal-legend-item">
            <i className="cal-dot core" /> Core Banking / Tier-0
          </span>
          <span className="cal-legend-item">
            <i className="cal-dot expedited" /> Expedited / Security
          </span>
          <span className="cal-legend-item">
            <i className="cal-dot normal" /> Digital / Infra
          </span>
          <span className="cal-legend-item">
            <i className="cal-dot conflict" /> Concurrent Conflict
          </span>
          <span className="cal-legend-item">
            <i className="cal-dot freeze" /> Blackout / Freeze Date
          </span>
        </div>

        <div className="master-cal-grid">
          {calendarDays.map((day) => {
            const events = windowsByDay.get(day.isoDay) || [];
            const hasCriticalFreeze = day.freezes.some((f) => f.tone === 'critical');
            const hasFreeze = day.freezes.length > 0;
            return (
              <div
                key={day.isoDay}
                className={`master-cal-cell ${day.isToday ? 'today' : ''} ${hasCriticalFreeze ? 'freeze-critical' : hasFreeze ? 'freeze-warn' : ''}`}
              >
                <div className="master-cal-cell-head">
                  <span className="master-cal-daynum tabular-nums">
                    {day.weekdayShort} <b>{day.monthShort} {day.dayNum}</b>
                  </span>
                  {day.isToday && <span className="cal-today-tag">TODAY</span>}
                </div>

                {day.freezes.length > 0 && (
                  <div className="master-cal-freeze-tags">
                    {day.freezes.map((fr) => (
                      <span key={fr.code} className={`cal-freeze-pill ${fr.tone}`}>
                        <Lock size={10} /> {fr.label}
                      </span>
                    ))}
                  </div>
                )}

                <div className="master-cal-events">
                  {events.map((ev) => {
                    const hasConflict = ev.conflictCount > 0;
                    const toneCls = hasConflict
                      ? 'conflict'
                      : ev.changeType === 'EMERGENCY'
                      ? 'emergency'
                      : ev.changeType === 'EXPEDITED'
                      ? 'expedited'
                      : ev.isCoreBanking
                      ? 'core'
                      : 'normal';
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className={`cal-event-chip ${toneCls}`}
                        onClick={() => onSelectChange(ev.id)}
                        title={`${ev.changeKey}: ${ev.title} (${ev.eatWindowLabel})`}
                      >
                        <div className="cal-event-top tabular-nums">
                          <span>{ev.changeKey}</span>
                          <span>{formatUtcHhMm(ev.plannedStart)}–{formatUtcHhMm(ev.plannedEnd)}</span>
                        </div>
                        <div className="cal-event-title">{ev.title}</div>
                        <div className="cal-event-meta">
                          <span>{ev.affectedSystem}</span>
                          {hasConflict && (
                            <span className="cal-conflict-tag">
                              <AlertTriangle size={10} /> CONFLICT
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                  {events.length === 0 && (
                    <div className="cal-empty-slot">EOD Freeze 22:00–00:30Z</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Window Simulator + Protected Freeze Dates */}
      <div className="admin-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Sparkles size={16} /> Proposed Window Conflict &amp; Freeze Simulator
              </h3>
              <p>Pre-check proposed deployment times against Core Banking concurrency and freeze rules before submitting to CAB.</p>
            </div>
          </div>

          <div className="form-grid">
            <label>
              Change Classification
              <select value={simType} onChange={(e) => setSimType(e.target.value)}>
                <option value="CORE_BANKING">Core Banking (CBS)</option>
                <option value="EXPEDITED">Expedited Change</option>
                <option value="NORMAL">Normal (CAB)</option>
                <option value="STANDARD">Standard (Pre-Approved)</option>
                <option value="EMERGENCY">Emergency (ECAB)</option>
              </select>
            </label>
            <label>
              Target System / Cluster
              <input value={simSystem} onChange={(e) => setSimSystem(e.target.value)} />
            </label>
            <label>
              Business Service
              <input value={simService} onChange={(e) => setSimService(e.target.value)} />
            </label>
            <label>
              Quick Test Presets
              <div className="row-actions" style={{ marginTop: 2 }}>
                <button
                  type="button"
                  className="btn-inline"
                  onClick={() => {
                    const base = calendar.windows[0]?.plannedStart || new Date().toISOString();
                    setSimStart(base.slice(0, 16));
                    setSimEnd(new Date(new Date(base).getTime() + 2 * 3600_000).toISOString().slice(0, 16));
                    setSimType('CORE_BANKING');
                    setSimSystem('CBS Core Switch');
                  }}
                >
                  Test CBS Overlap
                </button>
                <button
                  type="button"
                  className="btn-inline"
                  onClick={() => {
                    const dt = new Date();
                    dt.setUTCDate(dt.getUTCDate() + 1);
                    dt.setUTCHours(22, 30, 0, 0);
                    setSimStart(dt.toISOString().slice(0, 16));
                    setSimEnd(new Date(dt.getTime() + 90 * 60_000).toISOString().slice(0, 16));
                  }}
                >
                  Test EOD Freeze
                </button>
              </div>
            </label>
            <label>
              Proposed Start (UTC)
              <input type="datetime-local" value={simStart} onChange={(e) => setSimStart(e.target.value)} />
            </label>
            <label>
              Proposed End (UTC)
              <input type="datetime-local" value={simEnd} onChange={(e) => setSimEnd(e.target.value)} />
            </label>
          </div>

          <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn-primary" disabled={simBusy} onClick={runWindowSimulation}>
              <CalendarClock size={14} /> Check Window Collisions
            </button>
          </div>

          {simResult && (
            <div className={`freeze-check-banner ${simResult.clear ? 'ok' : 'blocked'}`} style={{ marginTop: 12 }}>
              {simResult.clear ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <div>
                <strong>{simResult.message}</strong>
                {simResult.conflicts.length > 0 && (
                  <div className="cat-meta-text" style={{ color: 'inherit', marginTop: 4 }}>
                    Detected {simResult.conflicts.length} conflict(s):{' '}
                    {simResult.conflicts.map((c) => `${c.type} (${c.code})`).join(' · ')}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Lock size={16} /> Banking Blackout Dates &amp; Freeze Rules
              </h3>
              <p>Protected financial, payroll, regulatory, and DR exercise windows enforced by CMS scheduling</p>
            </div>
          </div>
          <div className="compact-list">
            {calendar.freezeWindows.map((blk) => (
              <div className="failed-item" key={blk.id}>
                <div className="failed-top">
                  <div>
                    <span className="record-key tabular-nums">{blk.id}</span>
                    <b>{blk.title}</b>
                  </div>
                  <span className="status-pill open tabular-nums">{blk.window}</span>
                </div>
                <p className="failed-detail">{blk.reason}</p>
                <div className="cat-meta-text">Scope: {blk.scope}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Master Planned Maintenance Window Register */}
      <section className="panel table-panel">
        <div className="panel-head">
          <div>
            <h3>
              <Layers size={16} /> Master Maintenance Window Schedule ({filteredWindows.length})
            </h3>
            <p>All planned production change windows with UTC/EAT display, Core Banking isolation flags, Go/No-Go readiness, and reschedule controls.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>RFC KEY &amp; TYPE</th>
                <th>SYSTEM &amp; SERVICE</th>
                <th>MAINTENANCE WINDOW (UTC / EAT)</th>
                <th>RISK &amp; READINESS</th>
                <th>CONFLICTS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredWindows.map((w) => (
                <tr key={w.id}>
                  <td onClick={() => onSelectChange(w.id)}>
                    <b className="record-key tabular-nums">{w.changeKey}</b>
                    <small>{w.changeType} · {w.status}</small>
                  </td>
                  <td onClick={() => onSelectChange(w.id)}>
                    <b className="record-title">{w.title}</b>
                    <small>
                      {w.affectedSystem} · {w.businessService} {w.isCoreBanking ? '· TIER-0 CBS' : ''}
                    </small>
                  </td>
                  <td className="tabular-nums" onClick={() => onSelectChange(w.id)}>
                    <b>{w.eatWindowLabel}</b>
                    <small>Implementer: {w.implementer}</small>
                  </td>
                  <td className="tabular-nums" onClick={() => onSelectChange(w.id)}>
                    <span className={`risk-badge ${(w.riskLevel || 'MEDIUM').toLowerCase()}`}>
                      {w.riskScore ?? '—'}/16 · {w.riskLevel}
                    </span>
                    <small>Go/No-Go: {w.goNoGoStatus}</small>
                  </td>
                  <td>
                    {w.conflictCount > 0 ? (
                      <span className="risk-badge critical">
                        {w.conflictCount} CONFLICT ({w.conflictCodes.join(', ')})
                      </span>
                    ) : (
                      <span className="status-pill completed">{w.freezeStatus || 'CLEAR'}</span>
                    )}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn-inline" onClick={() => onSelectChange(w.id)}>
                        Inspect
                      </button>
                      {['APPROVED', 'SCHEDULED'].includes(w.status) && (
                        <button type="button" className="btn-inline primary" onClick={() => openRescheduleDrawer(w)}>
                          <Clock size={12} /> Reschedule
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {rescheduleTarget && (
        <div className="modal-backdrop" onClick={() => setRescheduleTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <div className="modal-head">
              <div>
                <h2>Reschedule Maintenance Window</h2>
                <p>
                  {rescheduleTarget.changeKey} — {rescheduleTarget.title}
                </p>
              </div>
            </div>
            <div className="form-grid">
              <label className="full">
                New Planned Start (UTC)
                <input
                  type="datetime-local"
                  value={newStartInput}
                  onChange={(e) => setNewStartInput(e.target.value)}
                />
              </label>
              <label className="full">
                New Planned End (UTC)
                <input
                  type="datetime-local"
                  value={newEndInput}
                  onChange={(e) => setNewEndInput(e.target.value)}
                />
              </label>
              <label className="full">
                Optional Freeze Override Justification (Change Manager / Director)
                <input
                  value={overrideNote}
                  onChange={(e) => setOverrideNote(e.target.value)}
                  placeholder="Leave empty for standard clean window validation"
                />
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setRescheduleTarget(null)}>
                Cancel
              </button>
              <button type="button" className="btn-primary" disabled={busy} onClick={submitReschedule}>
                Save Rescheduled Window
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
