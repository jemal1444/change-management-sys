import fs from 'node:fs';
import path from 'node:path';

export class EvidenceRepository {
  constructor({ indexDir, queryDb }) {
    this.indexDir = path.resolve(indexDir);
    this.indexFile = path.join(this.indexDir, 'evidence-index.json');
    this.queryDb = queryDb;
    this.records = [];
    fs.mkdirSync(this.indexDir, { recursive: true });
    this.#loadFromDisk();
  }

  #loadFromDisk() {
    if (!fs.existsSync(this.indexFile)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.indexFile, 'utf8'));
      if (Array.isArray(parsed)) {
        this.records = parsed;
      }
    } catch {
      this.records = [];
    }
  }

  #persistToDisk() {
    fs.mkdirSync(this.indexDir, { recursive: true });
    const tmp = `${this.indexFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.records, null, 2), 'utf8');
    fs.renameSync(tmp, this.indexFile);
  }

  saveMetadata(record) {
    this.records.unshift(record);
    this.#persistToDisk();

    if (this.queryDb) {
      // Persist only evidence metadata columns (id, filename, size, sha256 hash, timestamp) — never blob data
      this.queryDb(
        `INSERT INTO evidence_files
         (id, entity_type, entity_id, original_name, stored_name, mime_type, size_bytes, sha256, scan_status, uploaded_by, uploaded_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO NOTHING`,
        [
          record.id,
          record.entityType,
          record.entityId,
          record.originalName,
          record.storedName,
          record.mimeType,
          record.sizeBytes,
          record.sha256,
          record.scanStatus,
          record.uploadedBy,
          record.uploadedAt,
        ]
      ).catch(() => {});
    }
    return record;
  }

  findById(id) {
    return this.records.find((r) => r.id === id) || null;
  }

  findAll({ entityType, entityId } = {}) {
    return this.records.filter((item) => {
      if (entityType && item.entityType !== String(entityType).toUpperCase()) return false;
      if (entityId && item.entityId !== String(entityId)) return false;
      return true;
    });
  }

  async syncFromDatabase() {
    if (!this.queryDb) return;
    const res = await this.queryDb(
      `SELECT id, entity_type, entity_id, original_name, stored_name, mime_type,
              size_bytes, sha256, scan_status, uploaded_by, uploaded_at
       FROM evidence_files
       ORDER BY uploaded_at DESC`
    );
    if (!res?.rows) return;
    const seen = new Set(this.records.map((r) => r.id));
    for (const row of res.rows) {
      if (!seen.has(row.id)) {
        this.records.push({
          id: row.id,
          entityType: row.entity_type,
          entityId: row.entity_id,
          originalName: row.original_name,
          storedName: row.stored_name,
          mimeType: row.mime_type,
          sizeBytes: Number(row.size_bytes),
          sha256: row.sha256,
          scanStatus: row.scan_status,
          scanEngine: 'BITSCOM AV-Signature & Magic-Byte Guard v1',
          uploadedBy: row.uploaded_by,
          uploadedAt:
            row.uploaded_at instanceof Date
              ? row.uploaded_at.toISOString()
              : String(row.uploaded_at),
        });
      }
    }
  }
}
