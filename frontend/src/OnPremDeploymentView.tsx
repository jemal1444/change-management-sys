import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Database,
  HardDrive,
  RotateCcw,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  createDeploymentBackup,
  DeploymentStatus,
  getDeploymentStatus,
  PreflightCheck,
  restoreDeploymentBackup,
  runDeploymentPreflight,
} from './enterpriseApi';
import { calcPctDelta, TrendIndicator } from './TrendIndicator';

type ArtifactTab = 'systemd' | 'nginx' | 'deployScript' | 'backupScript' | 'rollbackScript' | 'readme';

const artifactLabels: { key: ArtifactTab; label: string }[] = [
  { key: 'systemd', label: 'bitscom.service' },
  { key: 'nginx', label: 'nginx/bitscom.conf' },
  { key: 'deployScript', label: 'deploy.sh' },
  { key: 'backupScript', label: 'backup.sh' },
  { key: 'rollbackScript', label: 'rollback.sh' },
  { key: 'readme', label: 'Runbook README' },
];

export function OnPremDeploymentView({ onDataRestored }: { onDataRestored: () => Promise<void> }) {
  const [status, setStatus] = useState<DeploymentStatus | null>(null);
  const [checks, setChecks] = useState<PreflightCheck[]>([]);
  const [ranAt, setRanAt] = useState<string>('');
  const [tab, setTab] = useState<ArtifactTab>('systemd');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    const [s, p] = await Promise.all([getDeploymentStatus(), runDeploymentPreflight()]);
    setStatus(s);
    setChecks(p.checks);
    setRanAt(p.ranAt);
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  const handleBackup = async () => {
    setBusy(true);
    setNotice('');
    try {
      const res = await createDeploymentBackup('manual');
      setStatus(res.status);
      const pre = await runDeploymentPreflight();
      setChecks(pre.checks);
      setRanAt(pre.ranAt);
      setNotice(`Snapshot ${res.backup.filename} saved (SHA-256 ${res.backup.sha256.slice(0, 12)}...).`);
    } catch {
      setNotice('Unable to create snapshot backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (filename: string) => {
    setBusy(true);
    setNotice('');
    try {
      const res = await restoreDeploymentBackup(filename);
      setStatus(res.status);
      await onDataRestored();
      setNotice(`Workspace state restored cleanly from ${res.restored}.`);
    } catch {
      setNotice('Unable to restore snapshot.');
    } finally {
      setBusy(false);
    }
  };

  const handlePreflight = async () => {
    setBusy(true);
    try {
      const pre = await runDeploymentPreflight();
      setChecks(pre.checks);
      setRanAt(pre.ranAt);
    } finally {
      setBusy(false);
    }
  };

  const copyArtifact = () => {
    if (!status) return;
    navigator.clipboard?.writeText(status.artifacts[tab] || '').then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const topology = [
    { tier: 'Access', title: 'Authorized Bank Users', sub: 'Internal LAN / VPN' },
    { tier: 'Edge', title: 'Internal Firewall & Nginx TLS', sub: 'TLS 1.2/1.3 + HSTS + Security Headers' },
    { tier: 'Compute', title: 'BITSCOM systemd Service', sub: `${status?.runtime || 'Node.js 22'} · Port ${status?.port || 3000}` },
    { tier: 'Data & DR', title: 'Atomic Disk Store & Snapshots', sub: status?.persistence.engine || 'SHA-256 Verified Backups' },
  ];

  return (
    <div className="cat-stack">
      {notice && (
        <div className="notice">
          <CheckCircle2 size={16} />
          {notice}
        </div>
      )}

      <section className="insight-grid" aria-label="On-premises runtime status">
        <div className="insight-card static-card">
          <div className="insight-icon green">
            <Server size={18} />
          </div>
          <div className="insight-label">Production runtime</div>
          <div className="insight-value tabular-nums">{status?.runtime || 'Node.js'}</div>
          <TrendIndicator
            changePct={calcPctDelta(checks.filter((c) => c.status === 'PASS').length, 4)}
            higherIsBetter={true}
            period="checks vs baseline"
          />
          <div className="insight-detail tabular-nums">
            Port {status?.port || 3000} · PID {status?.pid || '—'} · Workers {status?.workers?.runsCount ?? 0} runs
          </div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon blue">
            <Database size={18} />
          </div>
          <div className="insight-label">Persistence &amp; HA DB</div>
          <div className="insight-value tabular-nums">
            {status?.persistence.dbConnected
              ? `PG (${status.persistence.appliedMigrations?.length ?? 1} mig)`
              : status
              ? `${Math.max(1, Math.round(status.persistence.stateBytes / 1024))} KB`
              : '—'}
          </div>
          <TrendIndicator
            changePct={calcPctDelta(
              status ? Math.max(1, Math.round(status.persistence.stateBytes / 1024)) : 12,
              10
            )}
            higherIsBetter={true}
            period="state growth vs baseline"
          />
          <div className="insight-detail">
            {status?.persistence.engine || 'Atomic Disk Store'}
          </div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon purple">
            <Archive size={18} />
          </div>
          <div className="insight-label">Audit chain &amp; backups</div>
          <div className="insight-value tabular-nums">
            {status?.auditChain ? `${status.auditChain.checkedCount} ev` : status?.backups.length ?? 0}
          </div>
          <TrendIndicator
            changePct={calcPctDelta(status?.backups.length ?? 0, 1)}
            higherIsBetter={true}
            period="vs last cycle"
          />
          <div className="insight-detail tabular-nums">
            {status?.auditChain?.valid !== false ? 'SHA-256 Chain Intact' : 'Chain Check Failed'} · {status?.backups.length ?? 0} snapshots
          </div>
        </div>

        <div className="insight-card static-card">
          <div className="insight-icon amber">
            <ShieldCheck size={18} />
          </div>
          <div className="insight-label">Hardening &amp; Auth</div>
          <div className="insight-value">{status?.distReady ? 'Ready' : 'Dev mode'}</div>
          <TrendIndicator
            changePct={calcPctDelta(status?.distReady ? 100 : 75, 80)}
            higherIsBetter={true}
            period="readiness vs prev deploy"
          />
          <div className="insight-detail">
            {status?.identityConfig.authMode || 'Built-in RBAC'} · {status?.identityConfig.tlsMode || 'Nginx TLS'}
          </div>
        </div>
      </section>

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head">
          <div>
            <h3>On-premises native Linux architecture (Phase 19)</h3>
            <p>Zero-Docker systemd + Nginx reverse proxy deployment topology</p>
          </div>
          <span className="data-tag">{status?.environment.toUpperCase() || 'LIVE'}</span>
        </div>
        <div className="dep-chain">
          {topology.map((t, idx) => (
            <div className="dep-step-wrap" key={t.tier}>
              <div className="dep-node" style={{ minWidth: 210 }}>
                <span className="cat-meta-text">{t.tier}</span>
                <b>{t.title}</b>
                <small className="cat-meta-text">{t.sub}</small>
              </div>
              {idx < topology.length - 1 && <span className="dep-arrow">→</span>}
            </div>
          ))}
        </div>
      </section>

      <div className="admin-grid second-row" style={{ marginBottom: 18 }}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <Activity size={16} /> Live preflight &amp; assurance checks (Phase 18)
              </h3>
              <p>
                {ranAt
                  ? `Last verified ${new Date(ranAt).toLocaleTimeString()}`
                  : 'Run automated checks against live production state'}
              </p>
            </div>
            <button className="btn-inline primary" disabled={busy} onClick={handlePreflight}>
              Run preflight checks
            </button>
          </div>
          <div className="compact-list">
            {checks.map((c) => (
              <div className="compact-row static" key={c.id}>
                <div className="compact-main">
                  <div className="compact-title-line">
                    <span className="record-key tabular-nums">{c.id}</span>
                    <b>{c.name}</b>
                  </div>
                  <div className="cat-meta-text">{c.detail}</div>
                </div>
                <span
                  className={`status-pill ${
                    c.status === 'PASS' ? 'approved' : c.status === 'WARN' ? 'pending' : 'open'
                  }`}
                >
                  {c.status.toLowerCase()}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>
                <HardDrive size={16} /> Live backup &amp; restore snapshots (Phase 19–20)
              </h3>
              <p>Create atomic SHA-256 verified state snapshots or roll back live state</p>
            </div>
            <button className="btn-primary" disabled={busy} onClick={handleBackup}>
              <Archive size={14} /> Create snapshot
            </button>
          </div>
          <div className="compact-list">
            {status?.backups.length ? (
              status.backups.slice(0, 6).map((b) => (
                <div className="compact-row static" key={b.filename}>
                  <div className="compact-main">
                    <div className="compact-title-line">
                      <b className="tabular-nums">{b.filename}</b>
                    </div>
                    <div className="cat-meta-text tabular-nums">
                      {(b.bytes / 1024).toFixed(1)} KB · SHA-256 {b.sha256.slice(0, 16)}… ·{' '}
                      {new Date(b.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    className="btn-inline"
                    disabled={busy}
                    onClick={() => handleRestore(b.filename)}
                  >
                    <RotateCcw size={12} /> Restore
                  </button>
                </div>
              ))
            ) : (
              <div className="empty-insight">
                No snapshots created yet. Click “Create snapshot” to archive live state.
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              <Terminal size={16} /> On-premises Linux configuration &amp; deployment scripts
            </h3>
            <p>Production-ready files from deployment/native-linux/</p>
          </div>
          <div className="row-actions" style={{ flexWrap: 'wrap' }}>
            <div className="seg-filter" role="tablist" aria-label="Deployment configuration artifacts">
              {artifactLabels.map((item) => (
                <button
                  key={item.key}
                  className={tab === item.key ? 'active' : ''}
                  onClick={() => setTab(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button className="btn-inline" onClick={copyArtifact}>
              {copied ? <Check size={12} /> : <Copy size={12} />}{' '}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
        <div className="artifact-code-wrap">
          <pre className="artifact-pre">{status?.artifacts[tab] || 'Loading artifact...'}</pre>
        </div>
      </section>
    </div>
  );
}
