import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;

export function createDbManager({ migrationsDir }) {
  const connectionString = process.env.BITSCOM_DB_URL || '';
  let pool = null;
  let connected = false;
  let lastError = null;
  let appliedMigrations = [];

  async function init() {
    if (!connectionString) {
      return { enabled: false, connected: false, engine: 'Atomic Disk Store (JSON + NDJSON)' };
    }

    try {
      const sslDisabled = process.env.BITSCOM_DB_SSL === 'false';
      pool = new Pool({
        connectionString,
        max: 20,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
        ssl: sslDisabled ? false : { rejectUnauthorized: process.env.BITSCOM_DB_SSL_STRICT === 'true' },
      });

      const client = await pool.connect();
      try {
        await client.query('SELECT 1');
        if (migrationsDir && fs.existsSync(migrationsDir)) {
          const files = fs
            .readdirSync(migrationsDir)
            .filter((f) => f.endsWith('.sql'))
            .sort();
          for (const file of files) {
            const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
            await client.query('BEGIN');
            await client.query(sql);
            await client.query(
              'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
              [file]
            );
            await client.query('COMMIT');
            appliedMigrations.push(file);
          }
        }
        connected = true;
        lastError = null;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
      return { enabled: true, connected: true, engine: 'PostgreSQL HA Pool', appliedMigrations };
    } catch (err) {
      connected = false;
      lastError = err?.message || 'PostgreSQL connection unavailable';
      console.warn('BITSCOM DB fallback active:', lastError);
      return { enabled: true, connected: false, engine: 'Atomic Disk Store (Fallback)', error: lastError };
    }
  }

  async function query(sql, params = []) {
    if (!pool || !connected) return null;
    return pool.query(sql, params);
  }

  async function withTransaction(fn) {
    if (!pool || !connected) return fn(null);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async function persistSnapshot(snapshot) {
    if (!pool || !connected) return false;
    await query(
      `INSERT INTO state_snapshots (snapshot_key, payload, updated_at)
       VALUES ('primary', $1::jsonb, NOW())
       ON CONFLICT (snapshot_key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      [JSON.stringify(snapshot)]
    );
    return true;
  }

  async function loadSnapshot() {
    if (!pool || !connected) return null;
    const r = await query(`SELECT payload FROM state_snapshots WHERE snapshot_key = 'primary'`);
    return r?.rows?.[0]?.payload || null;
  }

  function status() {
    return {
      configured: Boolean(connectionString),
      connected,
      engine: connected ? 'PostgreSQL HA Pool' : 'Atomic Disk Store (JSON + NDJSON)',
      appliedMigrations,
      poolTotal: pool ? pool.totalCount : 0,
      poolIdle: pool ? pool.idleCount : 0,
      lastError,
    };
  }

  return { init, query, withTransaction, persistSnapshot, loadSnapshot, status };
}
