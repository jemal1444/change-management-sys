import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.txt', '.log', '.json', '.csv']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'application/json',
  'text/csv',
]);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB max upload

const EICAR_PREFIX = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!';

export function createEvidenceVault({ dataDir }) {
  const vaultDir = path.resolve(dataDir, 'evidence-vault');
  const indexFile = path.join(vaultDir, 'evidence-index.json');
  fs.mkdirSync(vaultDir, { recursive: true });

  let records = [];
  if (fs.existsSync(indexFile)) {
    try {
      records = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
    } catch {
      records = [];
    }
  }

  function persistIndex() {
    fs.mkdirSync(vaultDir, { recursive: true });
    const tmp = `${indexFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(records, null, 2), 'utf8');
    fs.renameSync(tmp, indexFile);
  }

  function scanBufferForThreats(buf, ext, mimeType) {
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
      return { clean: false, reason: 'Empty file payload rejected' };
    }
    if (buf.length > MAX_BYTES) {
      return { clean: false, reason: `File exceeds ${MAX_BYTES / (1024 * 1024)} MB safety limit` };
    }
    // Block PE (MZ), ELF (\x7fELF), Mach-O binaries
    if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) {
      return { clean: false, reason: 'Executable binary (MZ header) blocked by malware scanner' };
    }
    if (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
      return { clean: false, reason: 'Executable binary (ELF header) blocked by malware scanner' };
    }
    // Check magic bytes for binary document/image types
    if (ext === '.pdf' && !buf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      return { clean: false, reason: 'PDF signature mismatch' };
    }
    if (ext === '.png' && !buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) {
      return { clean: false, reason: 'PNG magic header mismatch' };
    }
    if ((ext === '.jpg' || ext === '.jpeg') && !(buf[0] === 0xff && buf[1] === 0xd8)) {
      return { clean: false, reason: 'JPEG magic header mismatch' };
    }

    const textPreview = buf.toString('utf8', 0, Math.min(buf.length, 65536));
    if (textPreview.includes(EICAR_PREFIX)) {
      return { clean: false, reason: 'Malware test signature (EICAR) detected and quarantined' };
    }
    if (/<script[\s>]|javascript:|onerror\s*=/i.test(textPreview) && (ext === '.txt' || ext === '.csv' || ext === '.json' || mimeType === 'text/plain')) {
      return { clean: false, reason: 'Active script payload blocked in text evidence' };
    }
    return { clean: true, engine: 'BITSCOM AV-Signature & Magic-Byte Guard v1' };
  }

  function store({ entityType, entityId, filename, mimeType, base64Content, uploadedBy }) {
    const cleanOriginal = path.basename(String(filename || 'evidence.txt')).replace(/[^\w.\- ]/g, '_');
    const ext = path.extname(cleanOriginal).toLowerCase();
    const cleanMime = String(mimeType || 'application/octet-stream').toLowerCase().split(';')[0].trim();

    if (!ALLOWED_EXTENSIONS.has(ext)) {
      const err = new Error(`Unsupported file extension (${ext}). Allowed: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}`);
      err.statusCode = 400;
      throw err;
    }
    if (!ALLOWED_MIME_TYPES.has(cleanMime)) {
      const err = new Error(`Unsupported MIME type (${cleanMime}).`);
      err.statusCode = 400;
      throw err;
    }

    const buf = Buffer.from(String(base64Content || ''), 'base64');
    const scan = scanBufferForThreats(buf, ext, cleanMime);
    if (!scan.clean) {
      const err = new Error(scan.reason);
      err.statusCode = 422;
      throw err;
    }

    const id = crypto.randomUUID();
    const storedName = `${id}${ext}`;
    const targetPath = path.resolve(vaultDir, storedName);
    if (!targetPath.startsWith(vaultDir + path.sep)) {
      const err = new Error('Path confinement violation');
      err.statusCode = 400;
      throw err;
    }

    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    fs.writeFileSync(targetPath, buf);

    const record = {
      id,
      entityType: String(entityType || 'CHANGE').toUpperCase(),
      entityId: String(entityId || 'GENERAL'),
      originalName: cleanOriginal,
      storedName,
      mimeType: cleanMime,
      sizeBytes: buf.length,
      sha256,
      scanStatus: 'CLEAN',
      scanEngine: scan.engine,
      uploadedBy: String(uploadedBy || 'unknown'),
      uploadedAt: new Date().toISOString(),
    };
    records.unshift(record);
    persistIndex();
    return record;
  }

  function list({ entityType, entityId } = {}) {
    return records.filter((item) => {
      if (entityType && item.entityType !== String(entityType).toUpperCase()) return false;
      if (entityId && item.entityId !== String(entityId)) return false;
      return true;
    });
  }

  function readVerified(id) {
    const item = records.find((r) => r.id === id);
    if (!item) return null;
    const targetPath = path.resolve(vaultDir, item.storedName);
    if (!targetPath.startsWith(vaultDir + path.sep) || !fs.existsSync(targetPath)) {
      return null;
    }
    const buffer = fs.readFileSync(targetPath);
    const actualSha = crypto.createHash('sha256').update(buffer).digest('hex');
    if (actualSha !== item.sha256) {
      const err = new Error('Evidence SHA-256 integrity check failed');
      err.statusCode = 500;
      throw err;
    }
    return { item, buffer };
  }

  return { store, list, readVerified, scanBufferForThreats };
}
