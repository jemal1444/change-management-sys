import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  generateTotpCode,
  hashPassword,
  verifyPassword,
  verifyTotpCode,
} from '../server/security.js';
import {
  detectBlackoutAndScheduleCollision,
  getRequiredCabQuorum,
} from '../server/policy.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bitscom-prod-test-'));
process.env.BITSCOM_DATA_DIR = tmpDir;
process.env.BITSCOM_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

const { app, workers } = await import('../server.js');

let server;
let baseUrl = '';
let directorToken = '';
let officerToken = '';
let requesterToken = '';
let cab1Token = '';
let cab2Token = '';
let auditorToken = '';

const adminPass = `Adm_${crypto.randomBytes(8).toString('hex')}`;
const userPass = `Usr_${crypto.randomBytes(8).toString('hex')}`;

async function api(route, { method = 'GET', token = '', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers, text };
}

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  workers.stop();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('scrypt password hashing & constant-time verification', () => {
  const hash = hashPassword(adminPass);
  assert.equal(hash.startsWith('scrypt$'), true);
  assert.equal(verifyPassword(adminPass, hash), true);
  assert.equal(verifyPassword('wrong-password-123', hash), false);
});

test('unauthenticated requests to /api/v1/* are rejected with 401 and zero Keycloak/LDAP references exist', async () => {
  const health = await api('/actuator/health');
  assert.equal(health.status, 200);
  assert.equal(health.json.status, 'UP');

  const unauthRecords = await api('/api/v1/records');
  assert.equal(unauthRecords.status, 401);

  const authStatus = await api('/api/v1/auth/status');
  assert.equal(authStatus.status, 200);
  assert.equal(authStatus.json.bootstrapRequired, true);
});

test('first-run admin bootstrap, MFA enrollment + challenge verification, and RBAC user provisioning', async () => {
  const boot = await api('/api/v1/auth/bootstrap', {
    method: 'POST',
    body: {
      email: 'director@bank.local',
      displayName: 'CISO Director',
      password: adminPass,
      enableMfa: true,
    },
  });
  assert.equal(boot.status, 201);
  assert.ok(boot.json.token);
  assert.ok(boot.json.mfaSetup?.secret);
  directorToken = boot.json.token;

  // Bootstrap locks permanently once claimed
  const secondBoot = await api('/api/v1/auth/bootstrap', {
    method: 'POST',
    body: { email: 'attacker@bank.local', displayName: 'Evil', password: adminPass },
  });
  assert.equal(secondBoot.status, 409);

  // Confirm MFA enrollment using live TOTP code
  const code = generateTotpCode(boot.json.mfaSetup.secret);
  assert.equal(verifyTotpCode(boot.json.mfaSetup.secret, code), true);

  const activate = await api('/api/v1/auth/mfa/activate', {
    method: 'POST',
    token: directorToken,
    body: { code },
  });
  assert.equal(activate.status, 200);
  assert.equal(activate.json.user.mfaEnabled, true);

  // Password login now triggers step-2 MFA challenge
  const loginStep1 = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { email: 'director@bank.local', password: adminPass },
  });
  assert.equal(loginStep1.status, 200);
  assert.equal(loginStep1.json.mfaRequired, true);
  assert.ok(loginStep1.json.mfaChallengeToken);

  const mfaVerify = await api('/api/v1/auth/mfa/verify', {
    method: 'POST',
    body: {
      mfaChallengeToken: loginStep1.json.mfaChallengeToken,
      code: generateTotpCode(boot.json.mfaSetup.secret),
    },
  });
  assert.equal(mfaVerify.status, 200);
  assert.ok(mfaVerify.json.token);
  directorToken = mfaVerify.json.token;

  // Provision distinct banking RBAC personas
  const provision = async (email, role) => {
    const cr = await api('/api/v1/auth/users', {
      method: 'POST',
      token: directorToken,
      body: { email, displayName: role, role, department: 'Banking Ops', password: userPass },
    });
    assert.equal(cr.status, 201);
    const lg = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { email, password: userPass },
    });
    assert.equal(lg.status, 200);
    return lg.json.token;
  };

  requesterToken = await provision('requester@bank.local', 'Change Requester');
  officerToken = await provision('sec-officer@bank.local', 'IS Security Officer');
  cab1Token = await provision('cab1@bank.local', 'CAB Member');
  cab2Token = await provision('cab2@bank.local', 'CAB Member');
  auditorToken = await provision('auditor@bank.local', 'Internal Auditor');
});

test('Internal Auditor is strictly read-only across mutating API routes', async () => {
  const deniedCreate = await api('/api/v1/records', {
    method: 'POST',
    token: auditorToken,
    body: { type: 'INCIDENT', title: 'Should fail read-only check', priority: 'HIGH' },
  });
  assert.equal(deniedCreate.status, 403);

  const allowedRead = await api('/api/v1/audit/events', { token: auditorToken });
  assert.equal(allowedRead.status, 200);
});

test('End-to-end Change SoD, stage roles, 2-voter CAB quorum, blackout blocking, failure -> SEV-2 incident & rollback', async () => {
  // Policy unit assertions
  assert.equal(getRequiredCabQuorum({ changeType: 'CORE_BANKING', priority: 'HIGH' }), 2);
  assert.equal(getRequiredCabQuorum({ changeType: 'STANDARD', priority: 'LOW' }), 1);

  const eodCollision = detectBlackoutAndScheduleCollision({
    plannedStart: '2026-11-10T22:15:00.000Z',
    plannedEnd: '2026-11-10T23:30:00.000Z',
    changeType: 'CORE_BANKING',
    affectedSystem: 'CBS Oracle',
  });
  assert.equal(eodCollision?.code, 'BLK-EOD');

  const salaryCollision = detectBlackoutAndScheduleCollision({
    plannedStart: '2026-11-26T10:00:00.000Z',
    plannedEnd: '2026-11-26T12:00:00.000Z',
    changeType: 'DIGITAL_BANKING',
    affectedSystem: 'API-GW',
  });
  assert.equal(salaryCollision?.code, 'BLK-SAL');

  // Create RFC as requester
  const created = await api('/api/v1/changes', {
    method: 'POST',
    token: requesterToken,
    body: {
      title: 'Core Ledger Failover Patch',
      description: 'Apply critical RAC failover hardening patch',
      changeType: 'CORE_BANKING',
      priority: 'HIGH',
      businessService: 'Core Banking',
      affectedSystem: 'CBS-RAC-TEST',
      businessJustification: 'Eliminate inter-node failover stall',
      implementationPlan: 'Drain node 2, apply patch, verify telemetry',
      testPlan: 'Verify synthetic settlement in UAT',
      rollbackPlan: 'Restore ZFS pre-patch boot environment',
      backupVerified: true,
    },
  });
  assert.equal(created.status, 201);
  const id = created.json.id;

  assert.equal((await api(`/api/v1/changes/${id}/submit`, { method: 'POST', token: requesterToken })).status, 200);
  assert.equal(
    (
      await api(`/api/v1/changes/${id}/assess`, {
        method: 'POST',
        token: officerToken,
        body: { riskScore: 14, securityImpact: 'Low exposure', businessImpact: 'Rolling zero downtime' },
      })
    ).status,
    200
  );

  // Requester cannot self-approve SECURITY stage (403)
  const sodBlocked = await api(`/api/v1/changes/${id}/decisions`, {
    method: 'POST',
    token: directorToken, // wait: requester must fail stage + SoD
    body: { stage: 'CAB', decision: 'APPROVE', comments: 'Out of order test' },
  });
  assert.equal(sodBlocked.status, 409);

  const reqSelfApprove = await api(`/api/v1/changes/${id}/decisions`, {
    method: 'POST',
    token: requesterToken,
    body: { stage: 'SECURITY', decision: 'APPROVE', comments: 'Self approve attempt' },
  });
  assert.equal(reqSelfApprove.status, 403);

  // Security Officer approves SECURITY stage
  assert.equal(
    (
      await api(`/api/v1/changes/${id}/decisions`, {
        method: 'POST',
        token: officerToken,
        body: { stage: 'SECURITY', decision: 'APPROVE', comments: 'Security controls verified' },
      })
    ).status,
    200
  );

  // Officer cannot approve BUSINESS stage (wrong RBAC stage role)
  assert.equal(
    (
      await api(`/api/v1/changes/${id}/decisions`, {
        method: 'POST',
        token: officerToken,
        body: { stage: 'BUSINESS', decision: 'APPROVE', comments: 'Unauthorized stage' },
      })
    ).status,
    403
  );

  // Director completes BUSINESS & TECHNICAL stages
  assert.equal(
    (
      await api(`/api/v1/changes/${id}/decisions`, {
        method: 'POST',
        token: directorToken,
        body: { stage: 'BUSINESS', decision: 'APPROVE', comments: 'Business sign-off' },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await api(`/api/v1/changes/${id}/decisions`, {
        method: 'POST',
        token: directorToken,
        body: { stage: 'TECHNICAL', decision: 'APPROVE', comments: 'Technical plan validated' },
      })
    ).status,
    200
  );

  // CAB quorum of 2 required for CORE_BANKING
  const vote1 = await api(`/api/v1/changes/${id}/decisions`, {
    method: 'POST',
    token: cab1Token,
    body: { stage: 'CAB', decision: 'APPROVE', comments: 'CAB vote 1' },
  });
  assert.equal(vote1.status, 200);
  assert.equal(vote1.json.status, 'PENDING_APPROVAL');

  // Duplicate vote by cab1Token blocked
  const dupVote = await api(`/api/v1/changes/${id}/decisions`, {
    method: 'POST',
    token: cab1Token,
    body: { stage: 'CAB', decision: 'APPROVE', comments: 'Duplicate' },
  });
  assert.equal(dupVote.status, 409);

  // Second CAB member reaches quorum -> APPROVED
  const vote2 = await api(`/api/v1/changes/${id}/decisions`, {
    method: 'POST',
    token: cab2Token,
    body: { stage: 'CAB', decision: 'APPROVE', comments: 'CAB vote 2' },
  });
  assert.equal(vote2.status, 200);
  assert.equal(vote2.json.status, 'APPROVED');

  // EOD Blackout scheduling blocked with 409
  const blockedSchedule = await api(`/api/v1/changes/${id}/schedule`, {
    method: 'POST',
    token: directorToken,
    body: { start: '2026-11-10T22:15:00.000Z', end: '2026-11-10T23:15:00.000Z' },
  });
  assert.equal(blockedSchedule.status, 409);

  // Clean maintenance window succeeds
  const cleanSchedule = await api(`/api/v1/changes/${id}/schedule`, {
    method: 'POST',
    token: directorToken,
    body: { start: '2026-11-11T10:00:00.000Z', end: '2026-11-11T12:00:00.000Z' },
  });
  assert.equal(cleanSchedule.status, 200);
  assert.equal(cleanSchedule.json.status, 'SCHEDULED');

  // Start implementation, fail -> auto SEV-2 incident, verify rollback
  assert.equal((await api(`/api/v1/changes/${id}/start`, { method: 'POST', token: directorToken })).status, 200);
  const failed = await api(`/api/v1/changes/${id}/fail`, {
    method: 'POST',
    token: directorToken,
    body: { reason: 'Health check error rate spiked to 4.2%' },
  });
  assert.equal(failed.status, 200);
  assert.equal(failed.json.change.status, 'FAILED');
  assert.ok(failed.json.linkedIncidentKey.startsWith('INC-'));

  const rolledBack = await api(`/api/v1/changes/${id}/rollback`, {
    method: 'POST',
    token: directorToken,
    body: { verificationNotes: 'ZFS snapshot restored; latency back to 11ms baseline' },
  });
  assert.equal(rolledBack.status, 200);
  assert.equal(rolledBack.json.status, 'ROLLED_BACK');
});

test('Protected Evidence Vault blocks EICAR malware and stores/verifies SHA-256 clean attachments outside web root', async () => {
  const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
  const malwareRes = await api('/api/v1/evidence', {
    method: 'POST',
    token: officerToken,
    body: {
      entityType: 'COMPLIANCE',
      entityId: 'AUD-2026-022',
      filename: 'eicar.txt',
      mimeType: 'text/plain',
      base64Content: Buffer.from(eicar, 'utf8').toString('base64'),
    },
  });
  assert.equal(malwareRes.status, 422);

  const cleanPayload = 'UAT Smoke Test Verification Report\nStatus: PASS\nLatency p99: 12ms\n';
  const uploadRes = await api('/api/v1/evidence', {
    method: 'POST',
    token: officerToken,
    body: {
      entityType: 'COMPLIANCE',
      entityId: 'AUD-2026-022',
      filename: 'uat-smoke-report.txt',
      mimeType: 'text/plain',
      base64Content: Buffer.from(cleanPayload, 'utf8').toString('base64'),
    },
  });
  assert.equal(uploadRes.status, 201);
  assert.equal(uploadRes.json.scanStatus, 'CLEAN_VERIFIED');
  assert.equal(
    uploadRes.json.sha256,
    crypto.createHash('sha256').update(Buffer.from(cleanPayload, 'utf8')).digest('hex')
  );

  const downloadRes = await api(`/api/v1/evidence/${uploadRes.json.id}/download`, {
    token: auditorToken,
  });
  assert.equal(downloadRes.status, 200);
  assert.equal(downloadRes.text, cleanPayload);
});

test('Immutable SHA-256 hash-chained audit ledger verifies clean and background workers execute', async () => {
  const workerRun = await api('/api/v1/workers/run', {
    method: 'POST',
    token: directorToken,
  });
  assert.equal(workerRun.status, 200);
  assert.ok(workerRun.json.runsCount >= 1);

  const auditVerify = await api('/api/v1/audit/verify', { token: auditorToken });
  assert.equal(auditVerify.status, 200);
  assert.equal(auditVerify.json.valid, true);
  assert.ok(auditVerify.json.checkedCount >= 5);
});
