export function createBackgroundWorkers({
  records,
  changes,
  certificateRecords,
  securityExceptions,
  auditLedger,
  connectorDispatcher,
}) {
  const state = {
    startedAt: new Date().toISOString(),
    lastRunAt: null,
    runsCount: 0,
    escalationsTriggered: 0,
    certWarningsTriggered: 0,
    pirAlertsTriggered: 0,
    connectorRetriesProcessed: 0,
    recentEvents: [],
  };
  const seenKeys = new Set();

  function recordWorkerEvent(type, key, title, detail) {
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    const ev = {
      id: `${type}-${Date.now()}-${state.recentEvents.length + 1}`,
      type,
      key,
      title,
      detail,
      detectedAt: new Date().toISOString(),
    };
    state.recentEvents.unshift(ev);
    if (state.recentEvents.length > 40) state.recentEvents.pop();
    auditLedger.append({
      actor: 'bitscom-worker',
      actorRole: 'SYSTEM_WORKER',
      action: `WORKER_${type}`,
      resourceType: 'GOVERNANCE_TIMER',
      resourceId: key,
      outcome: 'TRIGGERED',
      details: `${title} — ${detail}`,
    });
    return true;
  }

  async function runCycle() {
    state.runsCount += 1;
    state.lastRunAt = new Date().toISOString();
    const now = Date.now();

    // 1. SLA & Overdue Risk / Incident Escalation Scan
    for (const r of records) {
      if (['CLOSED', 'RESOLVED', 'REJECTED'].includes(r.status)) continue;
      if (r.dueDate && new Date(r.dueDate).getTime() < now) {
        if (
          recordWorkerEvent(
            'SLA_BREACH',
            `SLA-${r.recordKey}`,
            `${r.recordKey} breached target SLA`,
            `${r.title} (${r.owner || 'Unassigned'}) escalated`
          )
        ) {
          state.escalationsTriggered += 1;
        }
      }
    }

    // 2. Certificate & Exception Expiry Watch
    for (const cert of certificateRecords) {
      if (Number(cert.expiresInDays) <= 21) {
        if (
          recordWorkerEvent(
            'PKI_EXPIRY',
            `PKI-${cert.id}`,
            `Certificate ${cert.commonName} expires in ${cert.expiresInDays}d`,
            `Asset ${cert.asset} · Auto-ticket ${cert.autoRenewTicket || 'PENDING'}`
          )
        ) {
          state.certWarningsTriggered += 1;
        }
      }
    }

    for (const ex of securityExceptions) {
      if (ex.expiresAt && new Date(ex.expiresAt).getTime() - now <= 14 * 86_400_000) {
        recordWorkerEvent(
          'EXC_EXPIRY',
          `EXC-${ex.id}`,
          `Exception ${ex.id} approaching expiry (${ex.expiresAt})`,
          ex.title
        );
      }
    }

    // 3. Emergency Change Retrospective Watchdog
    for (const c of changes) {
      if (
        c.changeType === 'EMERGENCY' &&
        ['IMPLEMENTING', 'VERIFYING', 'COMPLETED'].includes(c.status) &&
        !c.postReview
      ) {
        if (
          recordWorkerEvent(
            'EMERGENCY_PIR',
            `PIR-${c.changeKey}`,
            `Emergency change ${c.changeKey} requires PIR sign-off`,
            'Mandatory 24h post-implementation review pending'
          )
        ) {
          state.pirAlertsTriggered += 1;
        }
      }
    }

    // 4. Outbound Connector Delivery Retries
    const retried = await connectorDispatcher.processRetries();
    state.connectorRetriesProcessed += retried;
    return getStatus();
  }

  let timer = null;

  function start(intervalMs = 60_000) {
    runCycle().catch(() => {});
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      runCycle().catch(() => {});
    }, intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
    return timer;
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function getStatus() {
    return { ...state };
  }

  return { runCycle, start, stop, getStatus };
}
