import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function createImmutableAuditLedger({ dataDir, queryDb, onForwardEvent }) {
  const auditFile = path.join(dataDir, 'immutable-audit.ndjson');
  const entries = [];
  let lastHash = '0'.repeat(64);

  function computeHash(prevHash, entry) {
    const payload = JSON.stringify({
      seq: entry.seq,
      eventId: entry.eventId,
      actor: entry.actor,
      actorRole: entry.actorRole,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      outcome: entry.outcome,
      details: entry.details,
      occurredAt: entry.occurredAt,
      prevHash,
    });
    return crypto.createHash('sha256').update(payload).digest('hex');
  }

  function loadExisting() {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      if (!fs.existsSync(auditFile)) return;
      const lines = fs.readFileSync(auditFile, 'utf8').split('\n').filter(Boolean);
      for (const line of lines) {
        const parsed = JSON.parse(line);
        entries.push(parsed);
        lastHash = parsed.entryHash || lastHash;
      }
    } catch (err) {
      console.error('Failed to reload audit chain:', err);
    }
  }

  loadExisting();

  function append({
    actor = 'system',
    actorRole = 'SYSTEM',
    action,
    resourceType,
    resourceId,
    outcome = 'SUCCESS',
    details = '',
  }) {
    const seq = entries.length + 1;
    const base = {
      seq,
      eventId: crypto.randomUUID(),
      actor: String(actor || 'system'),
      actorRole: String(actorRole || 'SYSTEM'),
      action: String(action),
      resourceType: String(resourceType),
      resourceId: String(resourceId),
      outcome: String(outcome),
      details: String(details || ''),
      occurredAt: new Date().toISOString(),
      prevHash: lastHash,
    };
    const entryHash = computeHash(lastHash, base);
    const full = { ...base, entryHash };
    entries.push(full);
    lastHash = entryHash;

    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.appendFileSync(auditFile, `${JSON.stringify(full)}\n`, 'utf8');
    } catch (err) {
      console.error('Failed to append immutable audit entry to disk:', err);
    }

    if (typeof queryDb === 'function') {
      queryDb(
        `INSERT INTO immutable_audit_log
         (event_id, actor, actor_role, action, resource_type, resource_id, outcome, details, prev_hash, entry_hash, occurred_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (event_id) DO NOTHING`,
        [
          full.eventId,
          full.actor,
          full.actorRole,
          full.action,
          full.resourceType,
          full.resourceId,
          full.outcome,
          full.details,
          full.prevHash,
          full.entryHash,
          full.occurredAt,
        ]
      ).catch(() => {});
    }

    if (typeof onForwardEvent === 'function') {
      onForwardEvent(full);
    }

    return full;
  }

  function list(limit = 100) {
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
    return entries.slice(-safeLimit).reverse();
  }

  function verifyChain() {
    let expectedPrev = '0'.repeat(64);
    for (let i = 0; i < entries.length; i += 1) {
      const e = entries[i];
      if (e.prevHash !== expectedPrev) {
        return { valid: false, checkedCount: i, brokenAtSeq: e.seq, reason: 'prevHash mismatch' };
      }
      const recomputed = computeHash(expectedPrev, e);
      if (recomputed !== e.entryHash) {
        return { valid: false, checkedCount: i, brokenAtSeq: e.seq, reason: 'entryHash mismatch' };
      }
      expectedPrev = e.entryHash;
    }
    return {
      valid: true,
      checkedCount: entries.length,
      headHash: lastHash,
      verifiedAt: new Date().toISOString(),
    };
  }

  return { append, list, verifyChain };
}
