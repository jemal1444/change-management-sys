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
  computeSha256,
  createEvidenceVault,
  getContentType,
  verifySha256,
} from '../server/evidence.js';
import {
  GO_NO_GO_CHECKLIST_ITEMS,
  calculateChangeRiskMatrix,
  detectBlackoutAndScheduleCollision,
  detectMasterCalendarConflicts,
  getRequiredCabQuorum,
  simulateCalendarWindow,
} from '../server/policy.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bitscom-prod-test-'));
process.env.BITSCOM_DATA_DIR = tmpDir;
process.env.BITSCOM_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

const { app, workers, evidenceVault } = await import('../server.js');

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
  server?.closeAllConnections?.();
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

  // Malformed (non-6-digit) code must be rejected with 400
  const malformedMfaVerify = await api('/api/auth/mfa/verify', {
    method: 'POST',
    body: {
      mfaChallengeToken: loginStep1.json.mfaChallengeToken,
      code: '123ab',
    },
  });
  assert.equal(malformedMfaVerify.status, 400);

  // Wrong 6-digit TOTP code must be rejected by /api/auth/mfa/verify
  const wrongMfaVerify = await api('/api/auth/mfa/verify', {
    method: 'POST',
    body: {
      mfaChallengeToken: loginStep1.json.mfaChallengeToken,
      code: '000000',
    },
  });
  assert.equal(wrongMfaVerify.status, 401);

  const mfaVerify = await api('/api/auth/mfa/verify', {
    method: 'POST',
    body: {
      mfaChallengeToken: loginStep1.json.mfaChallengeToken,
      code: generateTotpCode(boot.json.mfaSetup.secret),
    },
  });
  assert.equal(mfaVerify.status, 200);
  assert.equal(mfaVerify.json.verified, true);
  assert.equal(mfaVerify.json.mfaVerified, true);
  assert.equal(mfaVerify.json.user.mfaVerified, true);
  assert.ok(mfaVerify.json.token);
  directorToken = mfaVerify.json.token;

  // Provision distinct banking RBAC personas and verify critical-module MFA enforcement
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
    const preMfaToken = lg.json.token;

    // Non-critical dashboard summary allowed with password session
    const dashOk = await api('/api/v1/dashboard/summary', { token: preMfaToken });
    assert.equal(dashOk.status, 200);

    // Critical & sensitive routes strictly blocked by MfaAuthorizationFilter until MFA is verified
    const blockedChanges = await api('/api/v1/changes', { token: preMfaToken });
    assert.equal(blockedChanges.status, 403);
    assert.equal(blockedChanges.json.mfaRequired, true);

    const blockedFiles = await api('/api/files', { token: preMfaToken });
    assert.equal(blockedFiles.status, 403);
    assert.equal(blockedFiles.json.mfaRequired, true);

    const blockedAudit = await api('/api/v1/audit/events', { token: preMfaToken });
    assert.equal(blockedAudit.status, 403);
    assert.equal(blockedAudit.json.mfaRequired, true);

    if (role !== 'Internal Auditor') {
      const blockedMutation = await api('/api/v1/records', {
        method: 'POST',
        token: preMfaToken,
        body: { type: 'TICKET', title: 'Should fail pre-MFA', priority: 'LOW' },
      });
      assert.equal(blockedMutation.status, 403);
      assert.equal(blockedMutation.json.mfaRequired, true);
    }

    // Enroll TOTP MFA and verify via /api/auth/mfa/verify using active Bearer session
    const enr = await api('/api/auth/mfa/enroll', { method: 'POST', token: preMfaToken });
    assert.equal(enr.status, 200);
    assert.ok(enr.json.secret);

    const verifyStepUp = await api('/api/auth/mfa/verify', {
      method: 'POST',
      token: preMfaToken,
      body: { code: generateTotpCode(enr.json.secret) },
    });
    assert.equal(verifyStepUp.status, 200);
    assert.equal(verifyStepUp.json.verified, true);
    assert.equal(verifyStepUp.json.mfaVerified, true);
    assert.ok(verifyStepUp.json.token);

    // Confirm existing session state was updated to mfaVerified: true immediately
    const meAfterVerify = await api('/api/auth/me', { token: preMfaToken });
    assert.equal(meAfterVerify.status, 200);
    assert.equal(meAfterVerify.json.user.mfaVerified, true);

    return verifyStepUp.json.token;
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

test('EvidenceController stores outside web root, enforces strict Content-Type and auditor checks, verifies SHA-256, and tracks DB metadata only', async () => {
  // getContentType security validator rejects non-evidence extensions & verifies SHA-256 helpers
  assert.throws(
    () =>
      getContentType({
        filename: 'payload.sh',
        declaredMimeType: 'text/plain',
        buffer: Buffer.from('#!/bin/bash\nid\n', 'utf8'),
      }),
    /Unsupported file extension/
  );
  const sampleBuf = Buffer.from('audit-log-entry-2026', 'utf8');
  const validatedType = getContentType({
    filename: 'audit.log',
    declaredMimeType: 'text/plain',
    buffer: sampleBuf,
  });
  assert.equal(validatedType.contentType, 'text/plain');
  const digest = computeSha256(sampleBuf);
  assert.equal(verifySha256(sampleBuf, digest), true);
  assert.equal(verifySha256(Buffer.from('tampered', 'utf8'), digest), false);

  // Zero Docker deployment check
  assert.equal(fs.existsSync('Dockerfile'), false);
  assert.equal(fs.existsSync('docker-compose.yml'), false);
  assert.equal(fs.existsSync('deployment/native-linux/systemd/bitscom.service'), true);

  // Strict Content-Type mismatch (.pdf claiming text/plain) must be rejected with 415
  const mimeMismatchRes = await api('/api/evidence', {
    method: 'POST',
    token: officerToken,
    body: {
      entityType: 'COMPLIANCE',
      entityId: 'AUD-2026-022',
      filename: 'spoofed.pdf',
      mimeType: 'text/plain',
      base64Content: Buffer.from('%PDF-1.7\nspoof', 'utf8').toString('base64'),
    },
  });
  assert.equal(mimeMismatchRes.status, 415);

  // Internal Auditor is strictly blocked from uploading evidence (read-only)
  const auditorUploadDenied = await api('/api/evidence', {
    method: 'POST',
    token: auditorToken,
    body: {
      entityType: 'COMPLIANCE',
      entityId: 'AUD-2026-022',
      filename: 'auditor-note.txt',
      mimeType: 'text/plain',
      base64Content: Buffer.from('note', 'utf8').toString('base64'),
    },
  });
  assert.equal(auditorUploadDenied.status, 403);

  const eicar = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';
  const malwareRes = await api('/api/files/upload', {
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
  const expectedSha = crypto
    .createHash('sha256')
    .update(Buffer.from(cleanPayload, 'utf8'))
    .digest('hex');

  const uploadRes = await api('/api/files/upload', {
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
  assert.equal(uploadRes.json.originalName, 'uat-smoke-report.txt');
  assert.equal(uploadRes.json.sizeBytes, Buffer.byteLength(cleanPayload, 'utf8'));
  assert.equal(uploadRes.json.sha256, expectedSha);
  assert.equal(uploadRes.json.storedName, undefined);

  // Confirm physical storage is strictly outside web root (frontend/dist)
  const webRoot = path.resolve('frontend', 'dist');
  assert.equal(evidenceVault.vaultDir.startsWith(webRoot), false);
  assert.ok(evidenceVault.vaultDir.startsWith(path.resolve(tmpDir)));

  // Restricted access: unauthorized Change Requester cannot access COMPLIANCE audit evidence
  const deniedMeta = await api(`/api/files/${uploadRes.json.id}/metadata`, {
    token: requesterToken,
  });
  assert.equal(deniedMeta.status, 403);

  const deniedVerify = await api(`/api/evidence/${uploadRes.json.id}/verify`, {
    token: requesterToken,
  });
  assert.equal(deniedVerify.status, 403);

  const deniedDownload = await api(`/api/files/${uploadRes.json.id}/download`, {
    token: requesterToken,
  });
  assert.equal(deniedDownload.status, 403);

  // Authorized Internal Auditor verifies integrity and downloads with SHA-256 header
  const verifyRes = await api(`/api/evidence/${uploadRes.json.id}/verify`, {
    token: auditorToken,
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.json.integrityVerified, true);
  assert.equal(verifyRes.json.sha256, expectedSha);
  assert.equal(verifyRes.json.vaultStorageOutsideWebRoot, true);

  const downloadRes = await api(`/api/files/${uploadRes.json.id}/download`, {
    token: auditorToken,
  });
  assert.equal(downloadRes.status, 200);
  assert.equal(downloadRes.text, cleanPayload);
  assert.equal(downloadRes.headers.get('x-evidence-sha256'), expectedSha);

  // Verify database tracking stores metadata columns only (zero binary blob in SQL params)
  const recordedQueries = [];
  const isolatedVaultDir = path.join(tmpDir, 'db-contract-vault');
  const spyVault = createEvidenceVault({
    dataDir: isolatedVaultDir,
    queryDb: async (sql, params) => {
      recordedQueries.push({ sql, params });
      return { rows: [] };
    },
  });
  const spyPayload = 'DB Metadata Only Contract Verification Payload';
  const spyStored = spyVault.store({
    entityType: 'INCIDENT',
    entityId: 'INC-2026-999',
    filename: 'forensics-summary.txt',
    mimeType: 'text/plain',
    base64Content: Buffer.from(spyPayload, 'utf8').toString('base64'),
    uploadedBy: 'sec-officer@bank.local',
  });
  assert.equal(recordedQueries.length, 1);
  assert.match(recordedQueries[0].sql, /INSERT INTO evidence_files/i);
  assert.equal(recordedQueries[0].params[3], 'forensics-summary.txt');
  assert.equal(recordedQueries[0].params[6], Buffer.byteLength(spyPayload, 'utf8'));
  assert.equal(recordedQueries[0].params[7], spyStored.sha256);
  assert.equal(recordedQueries[0].params[10], spyStored.uploadedAt);
  assert.equal(
    recordedQueries[0].params.some((p) => Buffer.isBuffer(p) || String(p).includes(spyPayload)),
    false
  );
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

test('Environment admin password login persists account for TOTP MFA enrollment and step-2 challenge', async () => {
  const prevEnvPass = process.env.BITSCOM_ADMIN_PASSWORD;
  // Placeholder secret value must not lock env-admin mode on active users check
  process.env.BITSCOM_ADMIN_PASSWORD = 'change-me';
  try {
    const placeholderStatus = await api('/api/auth/status');
    assert.equal(placeholderStatus.status, 200);
    assert.equal(placeholderStatus.json.envAdminConfigured, false);
    assert.equal(placeholderStatus.json.hasRegisteredUsers, true);
  } finally {
    if (prevEnvPass === undefined) delete process.env.BITSCOM_ADMIN_PASSWORD;
    else process.env.BITSCOM_ADMIN_PASSWORD = prevEnvPass;
  }

  const runtimeSecret = `EnvAdm_${crypto.randomBytes(8).toString('hex')}`;
  process.env.BITSCOM_ADMIN_PASSWORD = runtimeSecret;
  try {
    const statusRes = await api('/api/auth/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.json.bootstrapRequired, false);
    assert.equal(statusRes.json.envAdminConfigured, true);
    assert.equal(statusRes.json.hasRegisteredUsers, true);

    // Non-admin email fails when not provisioned
    const badEmail = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'stranger@bank.local', password: runtimeSecret },
    });
    assert.equal(badEmail.status, 401);

    // admin@bank.local succeeds and provisions persistent record for MFA enrollment
    const envLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@bank.local', password: runtimeSecret },
    });
    assert.equal(envLogin.status, 200);
    assert.equal(envLogin.json.mfaRequired, false);
    assert.ok(envLogin.json.token);

    const enr = await api('/api/auth/mfa/enroll', {
      method: 'POST',
      token: envLogin.json.token,
    });
    assert.equal(enr.status, 200);
    assert.ok(enr.json.secret);

    const verified = await api('/api/auth/mfa/verify', {
      method: 'POST',
      token: envLogin.json.token,
      body: { code: generateTotpCode(enr.json.secret) },
    });
    assert.equal(verified.status, 200);
    assert.equal(verified.json.mfaVerified, true);

    // Next env-admin login enforces TOTP challenge step
    const secondLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@bank.local', password: runtimeSecret },
    });
    assert.equal(secondLogin.status, 200);
    assert.equal(secondLogin.json.mfaRequired, true);
  } finally {
    if (prevEnvPass === undefined) delete process.env.BITSCOM_ADMIN_PASSWORD;
    else process.env.BITSCOM_ADMIN_PASSWORD = prevEnvPass;
  }
});

test('12-Domain Platform APIs, AI Intelligence, and live cross-module mutations work without Keycloak/LDAP', async () => {
  const state = await api('/api/v1/platform/state', { token: directorToken });
  assert.equal(state.status, 200);
  assert.ok(state.json.serviceCatalog.length >= 6);
  assert.ok(state.json.regulatoryFrameworks.length >= 11);
  assert.ok(state.json.controlLibrary.length >= 8);
  assert.ok(state.json.siemSources.length >= 6);
  assert.ok(state.json.pamAccounts.length >= 4);
  assert.ok(state.json.bcpPlans.length >= 3);
  assert.ok(state.json.appInventory.length >= 4);
  assert.ok(state.json.vendors.length >= 4);
  assert.ok(state.json.knowledgeArticles.length >= 5);
  assert.equal(typeof state.json.executiveKpis.criticalServiceAvailability, 'number');
  assert.equal(state.json.aiInsights.analysts.length, 10);

  // Auditor is blocked from mutating platform endpoints
  const auditorDenied = await api('/api/v1/platform/service-requests', {
    method: 'POST',
    token: auditorToken,
    body: { catalogId: 'CAT-01', title: 'Should be blocked' },
  });
  assert.equal(auditorDenied.status, 403);

  // Create Service Catalog Request -> live Ticket & Work Order
  const reqRes = await api('/api/v1/platform/service-requests', {
    method: 'POST',
    token: officerToken,
    body: { catalogId: 'CAT-01', title: 'Provision clearing firewall ACL', priority: 'HIGH' },
  });
  assert.equal(reqRes.status, 201);
  assert.ok(reqRes.json.workOrderKey.startsWith('WO-'));

  // Promote Event to live Incident
  const promoRes = await api('/api/v1/platform/events/EVT-2026-882/promote', {
    method: 'POST',
    token: officerToken,
  });
  assert.equal(promoRes.status, 200);
  assert.ok(promoRes.json.incident.recordKey.startsWith('INC-'));

  // Execute Reusable Multi-Framework Control Test
  const ctrlRes = await api('/api/v1/platform/controls/CTRL-CRP-03/test', {
    method: 'POST',
    token: officerToken,
  });
  assert.equal(ctrlRes.status, 200);
  assert.equal(ctrlRes.json.lastResult, 'PASS');

  // Rotate PAM Account & enforce dual custody
  const pamRes = await api('/api/v1/platform/pam/PAM-04/rotate', {
    method: 'POST',
    token: directorToken,
  });
  assert.equal(pamRes.status, 200);
  assert.equal(pamRes.json.status, 'VAULTED');
  assert.equal(pamRes.json.dualCustody, true);

  // Create Knowledge SOP
  const kbRes = await api('/api/v1/platform/knowledge', {
    method: 'POST',
    token: officerToken,
    body: { type: 'SOP', title: 'SOP-99: Emergency DR Failover', category: 'Business Resilience', summary: 'Switchover checklist.' },
  });
  assert.equal(kbRes.status, 201);
  assert.ok(kbRes.json.id.startsWith('SOP-'));

  // AI Analyze validates empty prompt and returns deterministic insights safely when GEMINI_API_KEY is unset
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const emptyPrompt = await api('/api/v1/ai/analyze', {
      method: 'POST',
      token: directorToken,
      body: { domain: 'Executive Command', question: '' },
    });
    assert.equal(emptyPrompt.status, 400);

    const noKeyRes = await api('/api/v1/ai/analyze', {
      method: 'POST',
      token: directorToken,
      body: { domain: 'Executive Command', question: 'Summarize critical CVEs' },
    });
    assert.equal(noKeyRes.status, 503);
    assert.ok(Array.isArray(noKeyRes.json.deterministicInsights?.analysts));
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }

  // Immutable Vendor Risk Audit Logging & Threshold Override
  const missingReasonOverride = await api('/api/v1/platform/vendors/risk-audit', {
    method: 'POST',
    token: officerToken,
    body: {
      eventType: 'THRESHOLD_OVERRIDE',
      vendorName: 'National Telco USSD Gateway',
      inherentScore: 95,
      residualScore: 75,
      thresholdScore: 80,
      previousThreshold: 75,
      tier: 'HIGH',
      overrideReason: '',
    },
  });
  assert.equal(missingReasonOverride.status, 400);

  const calcAudit = await api('/api/v1/platform/vendors/risk-audit', {
    method: 'POST',
    token: officerToken,
    body: {
      eventType: 'RISK_CALCULATION',
      vendorName: 'Regional Card & ATM Processor',
      inherentScore: 81,
      residualScore: 58,
      thresholdScore: 75,
      tier: 'HIGH',
      overrideReason: 'Quarterly risk calculation snapshot',
    },
  });
  assert.equal(calcAudit.status, 201);
  assert.ok(calcAudit.json.entry.entryHash);
  assert.equal(calcAudit.json.entry.entryHash.length, 64);

  const overrideAudit = await api('/api/v1/platform/vendors/risk-audit', {
    method: 'POST',
    token: directorToken,
    body: {
      eventType: 'THRESHOLD_OVERRIDE',
      vendorName: 'Regional Card & ATM Processor',
      inherentScore: 81,
      residualScore: 58,
      thresholdScore: 68,
      previousThreshold: 75,
      tier: 'HIGH',
      overrideReason: 'Tightened threshold pending bridge letter delivery',
    },
  });
  assert.equal(overrideAudit.status, 201);
  assert.equal(overrideAudit.json.entry.prevHash, calcAudit.json.entry.entryHash);

  // Real-time Vendor SLA Breach Dispatch & Enterprise Overview Notification
  const slaBreach = await api('/api/v1/platform/vendors/sla-breach-dispatch', {
    method: 'POST',
    token: officerToken,
    body: {
      vendorId: 'VND-01',
      vendorName: 'Temenos / CBS Core Vendor',
      responseTimeMs: 410,
      responseThresholdMs: 250,
      uptimePct: 99.98,
      targetSlaPct: 99.95,
      autoTriggered: true,
    },
  });
  assert.equal(slaBreach.status, 201);
  assert.equal(slaBreach.json.receipt.triggerMode, 'AUTO_THRESHOLD_BREACH');
  assert.equal(slaBreach.json.monitor.breachStatus, 'BREACHED');

  const entAfterSla = await api('/api/v1/enterprise/overview', { token: officerToken });
  assert.equal(entAfterSla.status, 200);
  assert.ok(
    entAfterSla.json.notifications.some((n) => n.id === 'NTF-VND-SLA-VND-01'),
    'Breached vendor SLA alert must surface in notifications'
  );

  // Service-Task Context-Aware Record Creation with Mandatory Steps
  const taskRecordRes = await api('/api/v1/records', {
    method: 'POST',
    token: officerToken,
    body: {
      type: 'CHANGE',
      title: 'Deploy SWIFT mTLS gateway certificate rotation',
      priority: 'HIGH',
      service: 'Payment Gateway',
      affectedAsset: 'SWIFT-GW-01',
      owner: 'PKI Operations',
      taskKey: 'RELEASE_MGMT',
      taskDomain: 'Production Release & Deployment Package',
      mandatorySteps: [
        '01 Request Initiation [MANDATORY_GATE_VERIFIED]',
        '02 Registration [MANDATORY_GATE_VERIFIED]',
        '05 Security & Risk [MANDATORY_GATE_VERIFIED]',
      ],
      taskMetadata: {
        changeWindow: 'Saturday 01:00-02:30 UTC',
        backupRef: 'ZFS-SNAP-SWIFT-01',
      },
    },
  });
  assert.equal(taskRecordRes.status, 201);
  assert.equal(taskRecordRes.json.taskKey, 'RELEASE_MGMT');
  assert.equal(taskRecordRes.json.mandatorySteps.length, 3);

  // Zero Keycloak or LDAP/AD dependencies in source files
  const scanFiles = [
    ...fs.readdirSync('server').map((f) => path.join('server', f)),
    ...fs.readdirSync('frontend/src').filter((f) => f.endsWith('.ts') || f.endsWith('.tsx')).map((f) => path.join('frontend/src', f)),
  ].filter((fp) => fs.statSync(fp).isFile());
  for (const fp of scanFiles) {
    const content = fs.readFileSync(fp, 'utf8').toLowerCase();
    assert.equal(content.includes('keycloak'), false, `Unexpected keycloak reference in ${fp}`);
    assert.equal(content.includes('ldap://') || content.includes('ldaps://'), false, `Unexpected LDAP reference in ${fp}`);
  }
});

test('Banking Change Management & CAB Blueprint: 4-16 Risk Matrix, SoD RFC, Conditional/Defer Votes, Weekly CAB Agenda, and Mandatory PIR', async () => {
  assert.equal(fs.existsSync('database/migrations/V002__change_cab_blueprint.sql'), true);

  // 1. Risk Matrix routing tiers
  const lowStd = calculateChangeRiskMatrix({
    systemTier: 1,
    serviceOutage: 1,
    rollbackComplexity: 1,
    securityDataScope: 1,
    changeType: 'STANDARD',
  });
  assert.equal(lowStd.score, 4);
  assert.equal(lowStd.level, 'LOW');
  assert.match(lowStd.routingSummary, /Auto-routed/i);

  const med = calculateChangeRiskMatrix({
    systemTier: 2,
    serviceOutage: 2,
    rollbackComplexity: 2,
    securityDataScope: 2,
    changeType: 'NORMAL',
  });
  assert.equal(med.score, 8);
  assert.equal(med.level, 'MEDIUM');

  const high = calculateChangeRiskMatrix({
    systemTier: 3,
    serviceOutage: 3,
    rollbackComplexity: 3,
    securityDataScope: 3,
    changeType: 'CORE_BANKING',
  });
  assert.equal(high.score, 12);
  assert.equal(high.level, 'HIGH');
  assert.equal(high.cabQuorum, 2);

  const crit = calculateChangeRiskMatrix({
    systemTier: 4,
    serviceOutage: 4,
    rollbackComplexity: 3,
    securityDataScope: 4,
    changeType: 'CORE_BANKING',
  });
  assert.equal(crit.score, 15);
  assert.equal(crit.level, 'CRITICAL');
  assert.equal(crit.requiresDrStandby, true);

  // 2. Requester == Implementer SoD blocked on RFC creation
  const sodCreateBlocked = await api('/api/v1/changes', {
    method: 'POST',
    token: requesterToken,
    body: {
      title: 'SoD Violation Test RFC',
      description: 'Should be rejected when requester and implementer match',
      changeType: 'CORE_BANKING',
      priority: 'HIGH',
      requester: 'requester@bank.local',
      implementer: 'requester@bank.local',
    },
  });
  assert.equal(sodCreateBlocked.status, 400);

  // 3. Create Full Section 1-5 RFC with Risk Matrix
  const fullRfc = await api('/api/v1/changes', {
    method: 'POST',
    token: requesterToken,
    body: {
      title: 'SWIFT Gateway HSM Key Rotation & TLS 1.3 Hardening',
      description: 'Rotate HSM signing slots and enforce mTLS across SWIFT perimeter.',
      changeType: 'CORE_BANKING',
      changeCategory: 'Payment Switch',
      priority: 'CRITICAL',
      businessService: 'Payment Gateway',
      affectedSystem: 'SWIFT-GW-TEST',
      affectedAssets: 'SWIFT-GW-01 (10.12.4.18), HSM-01',
      implementer: 'payments-sre@bank.local',
      businessJustification: 'SWIFT CSP annual key rotation compliance',
      businessImpact: 'Hot standby switchover; zero outage',
      regulatoryFlag: true,
      regulatoryScope: 'PCI-DSS HSM & SWIFT CSP',
      plannedStart: '2026-11-12T10:00:00.000Z',
      plannedEnd: '2026-11-12T12:00:00.000Z',
      implementationPlan: '1. Drain standby. 2. Rotate key slot. 3. Verify clearing ACK.',
      backupVerified: true,
      backupSnapshotRef: 'HSM-BK-2026-11',
      rollbackPlan: 'Restore slot alias to previous active key version',
      backoutTriggerTime: 'T+10 mins or ACK error > 0',
      rollbackDuration: '4 mins',
      testPlan: 'Sandbox ISO 20022 round-trip passed',
      uatSignoffRef: 'UAT-SWF-2026-88',
      securityClearanceId: 'SEC-CLR-2026-501',
      postChangeValidation: 'Zero SIEM TLS alerts and 100% SWIFT ACK',
      drStandbyConfirmed: true,
      riskMatrix: { systemTier: 4, serviceOutage: 3, rollbackComplexity: 3, securityDataScope: 4 },
    },
  });
  assert.equal(fullRfc.status, 201);
  assert.equal(fullRfc.json.riskScore, 14);
  assert.equal(fullRfc.json.riskLevel, 'CRITICAL');
  assert.equal(fullRfc.json.freezeStatus, 'CLEAR');
  const chgId = fullRfc.json.id;

  // Submit & Assess with Matrix
  assert.equal((await api(`/api/v1/changes/${chgId}/submit`, { method: 'POST', token: requesterToken })).status, 200);
  const assessed = await api(`/api/v1/changes/${chgId}/assess`, {
    method: 'POST',
    token: officerToken,
    body: {
      riskMatrix: { systemTier: 4, serviceOutage: 3, rollbackComplexity: 3, securityDataScope: 4 },
      securityImpact: 'HSM FIPS 140-3 slot integrity preserved',
      businessImpact: 'Dual-node standby zero downtime',
      drStandbyConfirmed: true,
    },
  });
  assert.equal(assessed.status, 200);
  assert.equal(assessed.json.status, 'PENDING_APPROVAL');

  // Security Conditional Approval & Business Deferral -> Resubmit
  const secCond = await api(`/api/v1/changes/${chgId}/decisions`, {
    method: 'POST',
    token: officerToken,
    body: {
      stage: 'SECURITY',
      decision: 'APPROVE_CONDITIONAL',
      comments: 'Approved conditional on HSM dual-custody signoff',
      conditions: 'HSM dual-custody officer present at T-15m',
    },
  });
  assert.equal(secCond.status, 200);

  const busDefer = await api(`/api/v1/changes/${chgId}/decisions`, {
    method: 'POST',
    token: directorToken,
    body: {
      stage: 'BUSINESS',
      decision: 'DEFER',
      comments: 'Deferring 24h for partner treasury confirmation',
    },
  });
  assert.equal(busDefer.status, 200);
  assert.equal(busDefer.json.status, 'DEFERRED');

  // Weekly CAB Agenda API returns 5 timed sections
  const agendaRes = await api('/api/v1/changes/cab-agenda', { token: directorToken });
  assert.equal(agendaRes.status, 200);
  assert.equal(agendaRes.json.sections.length, 5);
  assert.ok(agendaRes.json.standardCatalog.length >= 4);
  assert.ok(agendaRes.json.sections[1].items.some((e) => e.changeKey === 'CHG-2026-E9M10234'));

  // Resubmit Deferred RFC -> complete stages -> Execute -> Mandatory PIR enforcement & Closure
  assert.equal((await api(`/api/v1/changes/${chgId}/submit`, { method: 'POST', token: requesterToken })).status, 200);
  assert.equal((await api(`/api/v1/changes/${chgId}/decisions`, { method: 'POST', token: directorToken, body: { stage: 'BUSINESS', decision: 'APPROVE', comments: 'Confirmed' } })).status, 200);
  assert.equal((await api(`/api/v1/changes/${chgId}/decisions`, { method: 'POST', token: directorToken, body: { stage: 'TECHNICAL', decision: 'APPROVE', comments: 'Confirmed' } })).status, 200);
  assert.equal((await api(`/api/v1/changes/${chgId}/decisions`, { method: 'POST', token: cab1Token, body: { stage: 'CAB', decision: 'APPROVE', comments: 'Vote 1' } })).status, 200);
  assert.equal((await api(`/api/v1/changes/${chgId}/decisions`, { method: 'POST', token: cab2Token, body: { stage: 'CAB', decision: 'APPROVE', comments: 'Vote 2' } })).status, 200);

  assert.equal((await api(`/api/v1/changes/${chgId}/schedule`, { method: 'POST', token: directorToken, body: { start: '2026-11-12T10:00:00.000Z', end: '2026-11-12T12:00:00.000Z' } })).status, 200);
  assert.equal((await api(`/api/v1/changes/${chgId}/start`, { method: 'POST', token: directorToken })).status, 200);
  assert.equal((await api(`/api/v1/changes/${chgId}/implementation`, { method: 'POST', token: directorToken, body: { result: 'HSM slots rotated cleanly' } })).status, 200);

  // Missing RCA summary on Critical PIR must reject with 400
  const missingPirRca = await api(`/api/v1/changes/${chgId}/pir`, {
    method: 'POST',
    token: directorToken,
    body: {
      outcome: 'COMPLETED_AS_PLANNED',
      startedOnTime: true,
      endedWithinWindow: true,
      appHealthPassed: true,
      coreReconciliation: 'YES',
      siemLogsNormal: true,
      rootCauseSummary: '',
    },
  });
  assert.equal(missingPirRca.status, 400);

  const pirSaved = await api(`/api/v1/changes/${chgId}/pir`, {
    method: 'POST',
    token: directorToken,
    body: {
      outcome: 'COMPLETED_AS_PLANNED',
      startedOnTime: true,
      endedWithinWindow: true,
      appHealthPassed: true,
      coreReconciliation: 'YES',
      siemLogsNormal: true,
      rootCauseSummary: 'Executed within approved window with dual-custody HSM validation.',
      correctiveActions: 'Archive temporary standby alert suppression rule.',
      signOffs: {
        changeManager: 'director@bank.local',
        infoSecRep: 'sec-officer@bank.local',
        systemOwner: 'payments-head@bank.local',
      },
      closeIfVerifying: true,
    },
  });
  assert.equal(pirSaved.status, 200);
  assert.equal(pirSaved.json.status, 'COMPLETED');
  assert.equal(pirSaved.json.pir.coreReconciliation, 'YES');
});

test('Master Change Calendar conflicts, Expedited RFC, Screening, 12-item Go/No-Go gate, Validator SoD & 10-Question PIR', async () => {
  assert.equal(fs.existsSync('database/migrations/V003__enterprise_change_calendar_workflow.sql'), true);

  // 1. Master Change Calendar API surfaces freeze windows + seeded Concurrent Core Banking conflict
  const calRes = await api('/api/v1/changes/calendar', { token: directorToken });
  assert.equal(calRes.status, 200);
  assert.ok(calRes.json.freezeWindows.length >= 5);
  assert.ok(calRes.json.windows.length >= 4);
  assert.ok(
    calRes.json.conflicts.some(
      (c) => c.type === 'CONCURRENT_CORE_BANKING' && c.severity === 'CRITICAL'
    ),
    'Seeded overlapping Core Banking windows must surface CONCURRENT_CORE_BANKING conflict'
  );

  // 2. Calendar conflict simulator detects EOD freeze collision and Core Banking overlap
  const eodCheck = await api('/api/v1/changes/calendar/check', {
    method: 'POST',
    token: directorToken,
    body: {
      plannedStart: '2026-11-10T22:30:00.000Z',
      plannedEnd: '2026-11-10T23:45:00.000Z',
      changeType: 'CORE_BANKING',
      changeCategory: 'Core Banking',
      businessService: 'Core Banking',
      affectedSystem: 'CBS Oracle Cluster',
    },
  });
  assert.equal(eodCheck.status, 200);
  assert.equal(eodCheck.json.blocking, true);
  assert.equal(eodCheck.json.freeze?.code, 'BLK-EOD');

  const seededCoreWindow = calRes.json.windows.find((w) => w.changeKey === 'CHG-2026-A1B2C3D4');
  assert.ok(seededCoreWindow);
  const overlapSim = simulateCalendarWindow({
    plannedStart: seededCoreWindow.plannedStart,
    plannedEnd: seededCoreWindow.plannedEnd,
    changeType: 'CORE_BANKING',
    businessService: 'Core Banking',
    affectedSystem: 'Card Settlement Switch',
    existingChanges: calRes.json.windows,
  });
  assert.equal(overlapSim.blocking, true);
  assert.ok(overlapSim.conflicts.some((c) => c.type === 'CONCURRENT_CORE_BANKING'));

  // 3. Create EXPEDITED Core Banking RFC with mandatory escalation & run Initial Screening (RETURN -> resubmit -> ACCEPT)
  const expCreated = await api('/api/v1/changes', {
    method: 'POST',
    token: requesterToken,
    body: {
      title: 'Expedited Core Banking GL Batch Deadlock Fix',
      description: 'Apply urgent deadlock retry tuning on CBS Ledger engine prior to salary cutoff.',
      changeType: 'EXPEDITED',
      changeCategory: 'Core Banking',
      priority: 'HIGH',
      businessService: 'Core Banking',
      affectedSystem: 'CBS Ledger Engine',
      affectedAssets: 'CBS-APP-01, CBS-DB-PROD-01',
      implementer: 'core-sre@bank.local',
      currentStateDesc: 'Retry threshold 1 causes batch contention under peak queue.',
      proposedStateDesc: 'Exponential backoff retry threshold 5 with idempotent lock.',
      expectedDowntimeMinutes: 0,
      dependencies: 'CBS Oracle RAC',
      businessJustification: 'Prevent recurring EOD settlement batch stall.',
      implementationPlan: '1. Apply runtime lock config. 2. Rolling bounce standby then primary.',
      testPlan: 'Verified in UAT settlement replay',
      uatSignoffRef: 'UAT-2026-EXP-09',
      securityClearanceId: 'SEC-CLR-2026-909',
      backupVerified: true,
      backupSnapshotRef: 'RMAN-EXP-2026',
      rollbackPlan: 'Revert parameter file and reload ledger worker pool',
      backoutTriggerTime: 'T+10 mins or queue lag > 500ms',
      rollbackDuration: '3 mins',
      postChangeValidation: 'GL trial balance & SIEM telemetry clean',
      regulatoryFlag: true,
      regulatoryScope: 'CBS ledger integrity',
      drStandbyConfirmed: true,
      riskMatrix: { systemTier: 4, serviceOutage: 1, rollbackComplexity: 2, securityDataScope: 4 },
    },
  });
  assert.equal(expCreated.status, 201);
  assert.equal(expCreated.json.changeType, 'EXPEDITED');
  assert.equal(expCreated.json.riskMatrix.escalationRules.length > 0, true);
  const expId = expCreated.json.id;

  // Initial Screening RETURN -> RETURNED -> Resubmit -> Screen ACCEPT -> ASSESSMENT
  const returned = await api(`/api/v1/changes/${expId}/screen`, {
    method: 'POST',
    token: directorToken,
    body: { decision: 'RETURN', notes: 'Attach explicit UAT deadlock replay timestamp' },
  });
  assert.equal(returned.status, 200);
  assert.equal(returned.json.status, 'RETURNED');

  const resubmitted = await api(`/api/v1/changes/${expId}/submit`, {
    method: 'POST',
    token: requesterToken,
  });
  assert.equal(resubmitted.status, 200);
  assert.equal(resubmitted.json.status, 'ASSESSMENT');

  const accepted = await api(`/api/v1/changes/${expId}/screen`, {
    method: 'POST',
    token: directorToken,
    body: { decision: 'ACCEPT', notes: 'Completeness & rollback steps verified' },
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.json.status, 'ASSESSMENT');

  // Risk assessment & approvals -> APPROVED -> Scheduled in clean window
  assert.equal(
    (
      await api(`/api/v1/changes/${expId}/assess`, {
        method: 'POST',
        token: officerToken,
        body: {
          riskMatrix: { systemTier: 4, serviceOutage: 1, rollbackComplexity: 2, securityDataScope: 4 },
          securityImpact: 'Ledger encryption & auth unchanged',
          businessImpact: 'Zero customer-facing outage',
          drStandbyConfirmed: true,
        },
      })
    ).status,
    200
  );
  assert.equal((await api(`/api/v1/changes/${expId}/decisions`, { method: 'POST', token: officerToken, body: { stage: 'SECURITY', decision: 'APPROVE', comments: 'OK' } })).status, 200);
  assert.equal((await api(`/api/v1/changes/${expId}/decisions`, { method: 'POST', token: directorToken, body: { stage: 'BUSINESS', decision: 'APPROVE', comments: 'OK' } })).status, 200);
  assert.equal((await api(`/api/v1/changes/${expId}/decisions`, { method: 'POST', token: directorToken, body: { stage: 'TECHNICAL', decision: 'APPROVE', comments: 'OK' } })).status, 200);
  assert.equal((await api(`/api/v1/changes/${expId}/decisions`, { method: 'POST', token: cab1Token, body: { stage: 'CAB', decision: 'APPROVE', comments: 'ECAB Expedited vote 1' } })).status, 200);
  assert.equal((await api(`/api/v1/changes/${expId}/decisions`, { method: 'POST', token: cab2Token, body: { stage: 'CAB', decision: 'APPROVE', comments: 'ECAB Expedited vote 2' } })).status, 200);

  const expScheduled = await api(`/api/v1/changes/${expId}/schedule`, {
    method: 'POST',
    token: directorToken,
    body: { start: '2026-11-15T10:00:00.000Z', end: '2026-11-15T11:30:00.000Z' },
  });
  assert.equal(expScheduled.status, 200);
  assert.equal(expScheduled.json.status, 'SCHEDULED');

  // 4. 12-item Go/No-Go gate blocks incomplete GO with 400 and passes when all 12 verified
  const partialChecklist = Object.fromEntries(GO_NO_GO_CHECKLIST_ITEMS.slice(0, 10).map((i) => [i.id, true]));
  const gngIncomplete = await api(`/api/v1/changes/${expId}/readiness`, {
    method: 'POST',
    token: directorToken,
    body: { decision: 'GO', checklist: partialChecklist, notes: 'Partial check' },
  });
  assert.equal(gngIncomplete.status, 400);

  const fullChecklist = Object.fromEntries(GO_NO_GO_CHECKLIST_ITEMS.map((i) => [i.id, true]));
  const gngComplete = await api(`/api/v1/changes/${expId}/readiness`, {
    method: 'POST',
    token: directorToken,
    body: { decision: 'GO', checklist: fullChecklist, notes: 'All 12 readiness gates verified green' },
  });
  assert.equal(gngComplete.status, 200);
  assert.equal(gngComplete.json.goNoGoStatus, 'GO');

  // 5. Implementation + Independent Validator SoD check + 10-question PIR closure
  assert.equal((await api(`/api/v1/changes/${expId}/start`, { method: 'POST', token: directorToken })).status, 200);
  assert.equal((await api(`/api/v1/changes/${expId}/implementation`, { method: 'POST', token: directorToken, body: { result: 'Completed cleanly' } })).status, 200);

  // Requester cannot self-verify (403 SoD)
  const reqVerifyBlocked = await api(`/api/v1/changes/${expId}/verify`, {
    method: 'POST',
    token: requesterToken,
    body: { outcome: 'PASSED', notes: 'Self-verify should fail' },
  });
  assert.equal(reqVerifyBlocked.status, 403);

  const indepVerify = await api(`/api/v1/changes/${expId}/verify`, {
    method: 'POST',
    token: officerToken,
    body: {
      outcome: 'PASSED',
      areas: { application: true, database: true, banking: true, monitoring: true },
      reconciliationRef: 'GL-RECON-EXP-001',
      notes: 'Independent validator verified all 10 banking checks.',
    },
  });
  assert.equal(indepVerify.status, 200);
  assert.equal(indepVerify.json.validationResult, 'PASSED');
  assert.equal(indepVerify.json.validatorId, 'sec-officer@bank.local');

  const pirClosed = await api(`/api/v1/changes/${expId}/pir`, {
    method: 'POST',
    token: directorToken,
    body: {
      outcome: 'COMPLETED_AS_PLANNED',
      startedOnTime: true,
      endedWithinWindow: true,
      appHealthPassed: true,
      coreReconciliation: 'YES',
      siemLogsNormal: true,
      cmdbUpdated: true,
      assessmentAnswers: {
        qSuccess: true,
        qScopeMaintained: true,
        qWindowRespected: true,
        qDowntimeWithinExp: true,
        qValidationPassed: true,
        qNoIncident: true,
        qNoRollback: true,
        qSecurityMaintained: true,
        qRecordsUpdated: true,
        qNoCorrectiveAction: true,
      },
      rootCauseSummary: 'Expedited retry threshold deployed cleanly with zero anomalies.',
      correctiveActions: 'None required.',
      closeIfVerifying: true,
    },
  });
  assert.equal(pirClosed.status, 200);
  assert.equal(pirClosed.json.status, 'COMPLETED');
  assert.equal(pirClosed.json.pir.cmdbUpdated, true);
  assert.equal(pirClosed.json.pir.assessmentAnswers.qSuccess, true);

  // Verify unit check on detectMasterCalendarConflicts directly
  const unitConflicts = detectMasterCalendarConflicts([
    {
      id: 'u1',
      changeKey: 'CHG-UNIT-1',
      title: 'Core Ledger Cutover',
      changeType: 'CORE_BANKING',
      businessService: 'Core Banking',
      affectedSystem: 'CBS App',
      status: 'SCHEDULED',
      plannedStart: '2026-11-18T10:00:00.000Z',
      plannedEnd: '2026-11-18T12:00:00.000Z',
    },
    {
      id: 'u2',
      changeKey: 'CHG-UNIT-2',
      title: 'Oracle DB PSU',
      changeType: 'DATABASE',
      businessService: 'Core Banking',
      affectedSystem: 'CBS Oracle DB',
      status: 'SCHEDULED',
      plannedStart: '2026-11-18T11:00:00.000Z',
      plannedEnd: '2026-11-18T13:00:00.000Z',
    },
  ]);
  assert.ok(unitConflicts.some((c) => c.type === 'CONCURRENT_CORE_BANKING'));
});



