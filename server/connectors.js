import crypto from 'node:crypto';
import net from 'node:net';

function isBlockedHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true;
  if (host === '169.254.169.254' || host.endsWith('.internal')) {
    return host === '169.254.169.254' || host === 'metadata.google.internal';
  }
  const ipType = net.isIP(host);
  if (ipType === 4) {
    const parts = host.split('.').map(Number);
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    // Allow RFC1918 only when explicitly opted in for on-prem bank LAN integrations
    if (process.env.BITSCOM_ALLOW_LAN_CONNECTORS !== 'true') {
      if (parts[0] === 10) return true;
      if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
      if (parts[0] === 192 && parts[1] === 168) return true;
    }
  }
  return false;
}

export function validateConnectorUrl(rawUrl) {
  if (!rawUrl || !String(rawUrl).trim()) return { ok: false, reason: 'Not configured' };
  try {
    const parsed = new URL(String(rawUrl).trim());
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      return { ok: false, reason: 'Only http/https endpoints allowed' };
    }
    if (isBlockedHost(parsed.hostname)) {
      return { ok: false, reason: 'Blocked loopback or cloud metadata host' };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, reason: 'Invalid URL' };
  }
}

export function createConnectorDispatcher() {
  const outboundQueue = [];

  function resolveEndpointFor(connectorId) {
    const envMap = {
      'INT-SIEM': process.env.BITSCOM_SIEM_WEBHOOK_URL,
      'INT-SOAR': process.env.BITSCOM_SOAR_WEBHOOK_URL,
      'INT-VULN': process.env.BITSCOM_VULN_API_URL,
      'INT-MAIL': process.env.BITSCOM_SMTP_RELAY_URL,
    };
    return envMap[connectorId] || '';
  }

  async function dispatch(connectorId, eventType, payload) {
    const delivery = {
      id: crypto.randomUUID(),
      connectorId,
      eventType,
      payload,
      attempts: 0,
      maxAttempts: 3,
      status: 'PENDING',
      nextAttemptAt: Date.now(),
      lastError: null,
      createdAt: new Date().toISOString(),
      deliveredAt: null,
    };
    outboundQueue.unshift(delivery);
    if (outboundQueue.length > 200) outboundQueue.pop();
    return attemptDelivery(delivery);
  }

  async function attemptDelivery(delivery) {
    const rawUrl = resolveEndpointFor(delivery.connectorId);
    delivery.attempts += 1;
    if (!rawUrl) {
      // Local connector loop mode (no external endpoint configured in sandbox)
      delivery.status = 'SIMULATED_LOCAL';
      delivery.deliveredAt = new Date().toISOString();
      return delivery;
    }

    const check = validateConnectorUrl(rawUrl);
    if (!check.ok) {
      delivery.status = 'BLOCKED';
      delivery.lastError = check.reason;
      return delivery;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(check.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-BITSCOM-Event': delivery.eventType },
        body: JSON.stringify(delivery.payload),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      delivery.status = 'DELIVERED';
      delivery.deliveredAt = new Date().toISOString();
      delivery.lastError = null;
    } catch (err) {
      delivery.lastError = err?.message || 'Dispatch failed';
      if (delivery.attempts >= delivery.maxAttempts) {
        delivery.status = 'DEAD_LETTER';
      } else {
        delivery.status = 'RETRYING';
        delivery.nextAttemptAt = Date.now() + delivery.attempts * 15_000;
      }
    }
    return delivery;
  }

  async function processRetries() {
    const now = Date.now();
    let retried = 0;
    for (const d of outboundQueue) {
      if (d.status === 'RETRYING' && d.nextAttemptAt <= now) {
        retried += 1;
        await attemptDelivery(d);
      }
    }
    return retried;
  }

  function listDeliveries(limit = 30) {
    return outboundQueue.slice(0, limit);
  }

  return { dispatch, processRetries, listDeliveries, resolveEndpointFor };
}
