import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  Download,
  FileCheck2,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  activateMfa,
  ADMIN_ROLES,
  AuthUser,
  createRbacUser,
  enrollMfa,
  listRbacUsers,
  MfaSetupPayload,
  READ_ONLY_ROLES,
  toggleRbacUser,
} from './auth';
import {
  AuditChainIntegrity,
  AuditLedgerEvent,
  ConnectorDelivery,
  downloadEvidenceFile,
  EvidenceItem,
  getAuditEvents,
  getIntegrationDeliveries,
  listEvidence,
  runWorkersCycle,
  uploadEvidence,
  verifyAuditChain,
  WorkersStatus,
} from './enterpriseApi';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Unable to read file bytes'));
    reader.readAsDataURL(file);
  });
}

export function EvidenceVaultPanel({
  entityType,
  entityId,
  title = 'Protected Evidence & Attachment Vault',
  readOnly = false,
}: {
  entityType: string;
  entityId?: string;
  title?: string;
  readOnly?: boolean;
}) {
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const res = await listEvidence(entityType, entityId);
      setItems(res.items || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load evidence vault.');
    }
  }, [entityType, entityId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setNotice('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Evidence attachment exceeds 5 MB security policy limit.');
      return;
    }
    setBusy(true);
    try {
      const base64Content = await readFileAsBase64(file);
      const stored = await uploadEvidence({
        entityType,
        entityId: entityId || 'GENERAL',
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Content,
      });
      setNotice(
        `Scanned & sealed ${stored.originalName} (SHA-256 ${stored.sha256.slice(0, 12)}...).`
      );
      await refresh();
    } catch (err: any) {
      setError(err?.message || 'Upload rejected by security validation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="audit-timeline-box" style={{ marginTop: 14 }}>
      <div
        className="risk-band-list-head"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
      >
        <span>
          <FileCheck2 size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          {title} ({items.length})
        </span>
        {!readOnly && (
          <label className="btn-inline primary" style={{ cursor: busy ? 'wait' : 'pointer' }}>
            <Upload size={12} /> {busy ? 'Scanning...' : 'Attach Evidence'}
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.txt,.log,.json,.csv"
              style={{ display: 'none' }}
              disabled={busy}
              onChange={handleFileChange}
            />
          </label>
        )}
      </div>

      {notice && (
        <div className="notice" style={{ marginBottom: 8 }}>
          <CheckCircle2 size={14} /> {notice}
        </div>
      )}
      {error && (
        <div className="notice" style={{ marginBottom: 8 }}>
          <AlertOctagon size={14} /> {error}
        </div>
      )}

      <div className="compact-list">
        {items.length ? (
          items.map((ev) => (
            <div className="compact-row static" key={ev.id}>
              <div className="compact-main">
                <div className="compact-title-line">
                  <span className="record-key tabular-nums">{ev.scanStatus}</span>
                  <b>{ev.originalName}</b>
                </div>
                <div className="cat-meta-text tabular-nums">
                  {(ev.sizeBytes / 1024).toFixed(1)} KB · SHA-256 {ev.sha256.slice(0, 16)}… · By{' '}
                  {ev.uploadedBy}
                </div>
              </div>
              <button
                type="button"
                className="btn-inline"
                onClick={() =>
                  downloadEvidenceFile(ev.id, ev.originalName).catch((err) =>
                    setError(err?.message || 'Download failed')
                  )
                }
              >
                <Download size={12} /> Download
              </button>
            </div>
          ))
        ) : (
          <div className="cat-meta-text">
            No protected attachments sealed yet. Accepted: PDF, PNG, JPG, TXT, LOG, JSON, CSV (AV &amp;
            SHA-256 verified outside web root).
          </div>
        )}
      </div>
    </div>
  );
}

export function ImmutableAuditPanel() {
  const [events, setEvents] = useState<AuditLedgerEvent[]>([]);
  const [integrity, setIntegrity] = useState<AuditChainIntegrity | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAudit = useCallback(async () => {
    setBusy(true);
    try {
      const res = await getAuditEvents(25);
      setEvents(res.events || []);
      setIntegrity(res.integrity || null);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    loadAudit().catch(() => {});
  }, [loadAudit]);

  const handleVerify = async () => {
    setBusy(true);
    try {
      const status = await verifyAuditChain();
      setIntegrity(status);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel" style={{ marginTop: 18 }}>
      <div className="panel-head">
        <div>
          <h3>
            <ShieldCheck size={16} /> Immutable Hash-Chained Audit Ledger
          </h3>
          <p>
            Append-only SHA-256 hash-linked governance events forwarded to SIEM webhook when configured
          </p>
        </div>
        <div className="row-actions">
          {integrity && (
            <span className={`status-pill ${integrity.valid ? 'approved' : 'open'} tabular-nums`}>
              {integrity.valid
                ? `CHAIN VALID (${integrity.checkedCount})`
                : `BROKEN AT #${integrity.brokenAtSeq}`}
            </span>
          )}
          <button type="button" className="btn-inline" disabled={busy} onClick={loadAudit}>
            <RefreshCw size={12} /> Refresh
          </button>
          <button type="button" className="btn-inline primary" disabled={busy} onClick={handleVerify}>
            Verify SHA-256 Chain
          </button>
        </div>
      </div>
      <div className="compact-list">
        {events.length ? (
          events.slice(0, 12).map((ev) => (
            <div className="compact-row static" key={ev.id}>
              <div className="compact-main">
                <div className="compact-title-line">
                  <span className="record-key tabular-nums">#{ev.seq} · {ev.action}</span>
                  <b>
                    {ev.actor} ({ev.actorRole})
                  </b>
                  <span className="audit-hash-pill tabular-nums">
                    sha256:{ev.entryHash.slice(0, 12)}…
                  </span>
                </div>
                <div className="cat-meta-text">
                  [{ev.resourceType}] {ev.details} · {new Date(ev.occurredAt).toLocaleString()}
                </div>
              </div>
              <span
                className={`status-pill ${
                  ev.outcome === 'DENIED' || ev.outcome === 'REJECTED' ? 'open' : 'approved'
                }`}
              >
                {ev.outcome.toLowerCase()}
              </span>
            </div>
          ))
        ) : (
          <div className="empty-insight">No immutable audit events recorded in this session yet.</div>
        )}
      </div>
    </section>
  );
}

export function MfaAndRbacManagementPanel({
  authUser,
  onUserUpdated,
  onReloadOverview,
}: {
  authUser: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onReloadOverview?: () => Promise<void>;
}) {
  const isAdmin = ADMIN_ROLES.has(authUser.role);
  const [setupPayload, setSetupPayload] = useState<MfaSetupPayload | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaNotice, setMfaNotice] = useState('');
  const [mfaError, setMfaError] = useState('');

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [newUser, setNewUser] = useState({
    email: '',
    displayName: '',
    role: 'IS Security Officer',
    department: 'IS Security',
    password: '',
  });
  const [userBusy, setUserBusy] = useState(false);
  const [userError, setUserError] = useState('');
  const [userNotice, setUserNotice] = useState('');

  const refreshUsers = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await listRbacUsers();
      setUsers(res.users || []);
      setRoles(res.roles || []);
    } catch {
      // ignore if user cannot list
    }
  }, [isAdmin]);

  useEffect(() => {
    refreshUsers();
  }, [refreshUsers]);

  const handleEnrollMfa = async () => {
    setMfaError('');
    setMfaNotice('');
    setMfaBusy(true);
    try {
      const payload = await enrollMfa();
      setSetupPayload(payload);
    } catch (err: any) {
      setMfaError(err?.message || 'Unable to start MFA enrollment.');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleActivateMfa = async (e: FormEvent) => {
    e.preventDefault();
    setMfaError('');
    setMfaNotice('');
    setMfaBusy(true);
    try {
      const res = await activateMfa(mfaCode.trim());
      onUserUpdated(res.user);
      setSetupPayload(null);
      setMfaCode('');
      setMfaNotice('TOTP Multi-Factor Authentication is now active on your account.');
    } catch (err: any) {
      setMfaError(err?.message || 'Invalid 6-digit TOTP verification code.');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setUserError('');
    setUserNotice('');
    if (newUser.password.length < 10) {
      setUserError('Password must be at least 10 characters.');
      return;
    }
    setUserBusy(true);
    try {
      const res = await createRbacUser(newUser);
      setUserNotice(`Provisioned ${res.user.email} (${res.user.role}).`);
      setNewUser({ ...newUser, email: '', displayName: '', password: '' });
      await refreshUsers();
      if (onReloadOverview) await onReloadOverview();
    } catch (err: any) {
      setUserError(err?.message || 'Unable to create RBAC user.');
    } finally {
      setUserBusy(false);
    }
  };

  const handleToggleUser = async (id: string) => {
    setUserError('');
    setUserBusy(true);
    try {
      await toggleRbacUser(id);
      await refreshUsers();
    } catch (err: any) {
      setUserError(err?.message || 'Unable to toggle user state.');
    } finally {
      setUserBusy(false);
    }
  };

  return (
    <div className="admin-grid second-row" style={{ marginBottom: 18 }}>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <KeyRound size={16} /> My TOTP Multi-Factor Security
            </h3>
            <p>RFC-6238 authenticator setup for {authUser.email} ({authUser.role})</p>
          </div>
          <span className={`status-pill ${authUser.mfaEnabled ? 'approved' : 'pending'}`}>
            {authUser.mfaEnabled ? 'MFA Active' : 'Not Enrolled'}
          </span>
        </div>

        {mfaNotice && (
          <div className="notice" style={{ marginBottom: 10 }}>
            <CheckCircle2 size={14} /> {mfaNotice}
          </div>
        )}
        {mfaError && (
          <div className="notice" style={{ marginBottom: 10 }}>
            <AlertOctagon size={14} /> {mfaError}
          </div>
        )}

        {setupPayload ? (
          <form onSubmit={handleActivateMfa} className="cat-stack" style={{ gap: 10 }}>
            <div className="mfa-secret-box">
              <small>Authenticator Base32 Secret</small>
              <code className="tabular-nums">{setupPayload.secret}</code>
              <small style={{ marginTop: 6 }}>Provisioning URI</small>
              <code className="mfa-uri">{setupPayload.otpauthUri}</code>
            </div>
            <div className="row-actions">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6-digit code"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{
                  background: '#09101c',
                  border: '1px solid #1e2e47',
                  borderRadius: 7,
                  padding: '7px 10px',
                  color: '#f1f5f9',
                  width: 140,
                }}
              />
              <button type="submit" className="btn-primary" disabled={mfaBusy}>
                Verify &amp; Activate
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSetupPayload(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="cat-stack" style={{ gap: 10 }}>
            <div className="cat-meta-text">
              {authUser.mfaEnabled
                ? 'Two-factor TOTP verification is required whenever you sign in with your password.'
                : 'Enroll an authenticator app to enforce 6-digit TOTP verification on every sign-in.'}
            </div>
            {!READ_ONLY_ROLES.has(authUser.role) && (
              <div>
                <button
                  type="button"
                  className="btn-inline primary"
                  disabled={mfaBusy}
                  onClick={handleEnrollMfa}
                >
                  <KeyRound size={12} /> {authUser.mfaEnabled ? 'Rotate TOTP Secret' : 'Enroll TOTP MFA'}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <UserCheck size={16} /> Built-in RBAC Accounts ({users.length})
            </h3>
            <p>Provision role-scoped accounts without external IdP or directory servers</p>
          </div>
          <span className="data-tag">{isAdmin ? 'ADMIN CONTROLS' : 'VIEW ONLY'}</span>
        </div>

        {userNotice && (
          <div className="notice" style={{ marginBottom: 8 }}>
            <CheckCircle2 size={14} /> {userNotice}
          </div>
        )}
        {userError && (
          <div className="notice" style={{ marginBottom: 8 }}>
            <AlertOctagon size={14} /> {userError}
          </div>
        )}

        {isAdmin ? (
          <>
            <form onSubmit={handleCreateUser} className="form-grid" style={{ marginBottom: 12 }}>
              <label>
                Email *
                <input
                  type="email"
                  required
                  placeholder="officer@bank.local"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                />
              </label>
              <label>
                Display Name *
                <input
                  type="text"
                  required
                  placeholder="Nadia Haddad"
                  value={newUser.displayName}
                  onChange={(e) => setNewUser({ ...newUser, displayName: e.target.value })}
                />
              </label>
              <label>
                RBAC Role *
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                >
                  {(roles.length ? roles : [authUser.role]).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Password (min 10 chars) *
                <input
                  type="password"
                  required
                  minLength={10}
                  placeholder="Strong passphrase"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                />
              </label>
              <div className="full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn-primary" disabled={userBusy}>
                  <Plus size={14} /> Provision RBAC User
                </button>
              </div>
            </form>

            <div className="compact-list">
              {users.map((u) => (
                <div className="compact-row static" key={u.id}>
                  <div className="compact-main">
                    <div className="compact-title-line">
                      <span className="record-key">{u.role}</span>
                      <b>{u.displayName}</b>
                    </div>
                    <div className="cat-meta-text">
                      {u.email} · {u.mfaEnabled ? 'MFA Active' : 'MFA Pending'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`btn-inline ${u.active !== false ? '' : 'primary'}`}
                    disabled={userBusy || u.id === authUser.id}
                    onClick={() => handleToggleUser(u.id)}
                  >
                    {u.active !== false ? 'Disable' : 'Enable'}
                  </button>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="cat-meta-text">
            RBAC account provisioning requires IS Security Director or System Administrator privileges.
          </div>
        )}
      </section>
    </div>
  );
}

export function ConnectorDeliveryWorkersPanel({
  refreshSignal,
}: {
  refreshSignal?: number;
}) {
  const [deliveries, setDeliveries] = useState<ConnectorDelivery[]>([]);
  const [workers, setWorkers] = useState<WorkersStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const res = await getIntegrationDeliveries();
      setDeliveries(res.deliveries || []);
      setWorkers(res.workers || null);
      setError('');
    } catch (err: any) {
      setError(err?.message || 'Unable to load outbound worker queue.');
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, refreshSignal]);

  const handleRunCycle = async () => {
    setBusy(true);
    setError('');
    try {
      const next = await runWorkersCycle();
      setWorkers(next);
      await refresh();
    } catch (err: any) {
      setError(err?.message || 'Admin privileges required to trigger worker cycle.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-grid second-row" style={{ marginTop: 18 }}>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Activity size={16} /> Scheduled Background Workers
            </h3>
            <p>SLA breach escalations, PKI/exception expiry alerts &amp; emergency PIR watchdogs</p>
          </div>
          <button type="button" className="btn-inline primary" disabled={busy} onClick={handleRunCycle}>
            <Play size={12} /> Run Worker Scan
          </button>
        </div>
        {error && (
          <div className="notice" style={{ marginBottom: 8 }}>
            <AlertOctagon size={14} /> {error}
          </div>
        )}
        <div className="risk-detail-meta-grid">
          <div>
            <small>Worker Cycles Executed</small>
            <b className="tabular-nums">{workers?.runsCount ?? 0}</b>
          </div>
          <div>
            <small>SLA Escalations Logged</small>
            <b className="tabular-nums">{workers?.slaEscalationsTriggered ?? 0}</b>
          </div>
          <div>
            <small>PKI / Exception Expiry Alerts</small>
            <b className="tabular-nums">{workers?.expiryAlertsTriggered ?? 0}</b>
          </div>
          <div>
            <small>Emergency PIR Watchdog</small>
            <b className="tabular-nums">{workers?.pirRemindersTriggered ?? 0}</b>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <ShieldCheck size={16} /> Outbound Webhook Retry &amp; Dead-Letter Queue
            </h3>
            <p>SSRF-validated dispatch deliveries across bank SIEM, SOAR, PKI &amp; SMTP endpoints</p>
          </div>
          <span className="data-tag tabular-nums">{deliveries.length} EVENTS</span>
        </div>
        <div className="compact-list">
          {deliveries.length ? (
            deliveries.slice(0, 6).map((d) => (
              <div className="compact-row static" key={d.id}>
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key">{d.connectorId}</span>
                    <b>{d.eventType}</b>
                  </div>
                  <div className="cat-meta-text tabular-nums">
                    Attempts {d.attempts}/{d.maxAttempts} · {d.lastError || `HTTP ${d.httpStatus || 200}`}
                  </div>
                </div>
                <span
                  className={`status-pill ${
                    d.status === 'DELIVERED' ? 'approved' : d.status === 'DEAD_LETTER' ? 'open' : 'pending'
                  }`}
                >
                  {d.status.toLowerCase()}
                </span>
              </div>
            ))
          ) : (
            <div className="empty-insight">
              No outbound webhook deliveries queued yet. Click &ldquo;Test Dispatch&rdquo; on any
              connector above.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
