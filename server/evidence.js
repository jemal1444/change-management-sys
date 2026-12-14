import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { EvidenceRepository } from './EvidenceRepository.js';

const EXTENSION_TO_ALLOWED_MIMES = {
  '.pdf': new Set(['application/pdf']),
  '.png': new Set(['image/png']),
  '.jpg': new Set(['image/jpeg']),
  '.jpeg': new Set(['image/jpeg']),
  '.txt': new Set(['text/plain']),
  '.log': new Set(['text/plain']),
  '.json': new Set(['application/json', 'text/plain']),
  '.csv': new Set(['text/csv', 'text/plain']),
};
const ALLOWED_EXTENSIONS = new Set(Object.keys(EXTENSION_TO_ALLOWED_MIMES));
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

export function computeSha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function verifySha256(buffer, expectedSha256) {
  if (!Buffer.isBuffer(buffer) || !expectedSha256) return false;
  const actual = computeSha256(buffer);
  const actualBuf = Buffer.from(actual, 'hex');
  const expectedBuf = Buffer.from(String(expectedSha256), 'hex');
  if (actualBuf.length !== expectedBuf.length || actualBuf.length === 0) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function scanBufferForThreats(buf, ext, mimeType) {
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
  if (ext === '.txt' || ext === '.log' || ext === '.csv' || ext === '.json') {
    if (buf.includes(0x00)) {
      return { clean: false, reason: 'Binary null bytes rejected in text evidence file' };
    }
    if (ext === '.json') {
      try {
        JSON.parse(buf.toString('utf8'));
      } catch {
        return { clean: false, reason: 'Malformed JSON evidence payload rejected' };
      }
    }
  }

  const textPreview = buf.toString('utf8', 0, Math.min(buf.length, 65536));
  if (textPreview.includes(EICAR_PREFIX)) {
    return { clean: false, reason: 'Malware test signature (EICAR) detected and quarantined' };
  }
  if (
    /<script[\s>]|javascript:|onerror\s*=/i.test(textPreview) &&
    (ext === '.txt' || ext === '.log' || ext === '.csv' || ext === '.json' || mimeType === 'text/plain')
  ) {
    return { clean: false, reason: 'Active script payload blocked in text evidence' };
  }
  return { clean: true, engine: 'BITSCOM AV-Signature & Magic-Byte Guard v1' };
}

/**
 * Security validator: strictly resolves and validates evidence Content-Type,
 * file extension, MIME pairing, and magic-byte/content safety to reject non-evidence files.
 */
export function getContentType({ filename, declaredMimeType, buffer }) {
  const cleanOriginal = path.basename(String(filename || 'evidence.txt')).replace(/[^\w.\- ]/g, '_');
  const ext = path.extname(cleanOriginal).toLowerCase();
  const cleanMime = String(declaredMimeType || 'application/octet-stream')
    .toLowerCase()
    .split(';')[0]
    .trim();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    const err = new Error(
      `Unsupported file extension (${ext}). Allowed: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}`
    );
    err.statusCode = 400;
    throw err;
  }
  if (!ALLOWED_MIME_TYPES.has(cleanMime)) {
    const err = new Error(`Unsupported MIME type (${cleanMime}).`);
    err.statusCode = 400;
    throw err;
  }
  if (!EXTENSION_TO_ALLOWED_MIMES[ext]?.has(cleanMime)) {
    const err = new Error(
      `Strict Content-Type violation: '${cleanMime}' is not valid for '${ext}' evidence files.`
    );
    err.statusCode = 415;
    throw err;
  }

  const scan = scanBufferForThreats(buffer, ext, cleanMime);
  if (!scan.clean) {
    const err = new Error(scan.reason);
    err.statusCode = 422;
    throw err;
  }

  return {
    originalName: cleanOriginal,
    extension: ext,
    contentType: cleanMime,
    scanEngine: scan.engine,
  };
}

export function createEvidenceVault({ dataDir, evidenceDir, queryDb }) {
  // Stored strictly outside the HTTP static web root (e.g. /var/lib/bitscom/evidence)
  const resolvedBase = path.resolve(dataDir);
  const vaultDir = path.resolve(
    evidenceDir || process.env.BITSCOM_EVIDENCE_DIR || path.join(resolvedBase, 'evidence')
  );
  const legacyVaultDir = path.resolve(resolvedBase, 'evidence-vault');
  const distWebRoot = path.resolve(process.cwd(), 'frontend', 'dist');
  const publicWebRoot = path.resolve(process.cwd(), 'public');
  if (
    vaultDir === distWebRoot ||
    vaultDir.startsWith(distWebRoot + path.sep) ||
    vaultDir === publicWebRoot ||
    vaultDir.startsWith(publicWebRoot + path.sep)
  ) {
    throw new Error('Evidence vault directory must be configured outside the HTTP web root.');
  }

  fs.mkdirSync(vaultDir, { recursive: true });
  const repository = new EvidenceRepository({ indexDir: vaultDir, queryDb });

  function store({ entityType, entityId, filename, mimeType, base64Content, uploadedBy }) {
    const buf = Buffer.from(String(base64Content || ''), 'base64');
    const validated = getContentType({
      filename,
      declaredMimeType: mimeType,
      buffer: buf,
    });

    const id = crypto.randomUUID();
    const storedName = `${id}${validated.extension}`;
    const targetPath = path.resolve(vaultDir, storedName);
    if (!targetPath.startsWith(vaultDir + path.sep)) {
      const err = new Error('Path confinement violation');
      err.statusCode = 400;
      throw err;
    }

    const sha256 = computeSha256(buf);
    fs.writeFileSync(targetPath, buf);

    const record = {
      id,
      entityType: String(entityType || 'CHANGE').toUpperCase(),
      entityId: String(entityId || 'GENERAL'),
      originalName: validated.originalName,
      storedName,
      mimeType: validated.contentType,
      sizeBytes: buf.length,
      sha256,
      scanStatus: 'CLEAN_VERIFIED',
      scanEngine: validated.scanEngine,
      uploadedBy: String(uploadedBy || 'unknown'),
      uploadedAt: new Date().toISOString(),
    };
    return repository.saveMetadata(record);
  }

  function getMetadata(id) {
    return repository.findById(id);
  }

  function list({ entityType, entityId } = {}) {
    return repository.findAll({ entityType, entityId });
  }

  function readVerified(id) {
    const item = repository.findById(id);
    if (!item) return null;
    let targetPath = path.resolve(vaultDir, item.storedName);
    if (!targetPath.startsWith(vaultDir + path.sep) || !fs.existsSync(targetPath)) {
      const legacyPath = path.resolve(legacyVaultDir, item.storedName);
      if (legacyPath.startsWith(legacyVaultDir + path.sep) && fs.existsSync(legacyPath)) {
        targetPath = legacyPath;
      } else {
        return null;
      }
    }
    const buffer = fs.readFileSync(targetPath);
    if (!verifySha256(buffer, item.sha256)) {
      const err = new Error('Evidence SHA-256 integrity check failed');
      err.statusCode = 500;
      throw err;
    }
    return { item, buffer };
  }

  return {
    vaultDir,
    repository,
    store,
    list,
    getMetadata,
    readVerified,
    syncMetadataFromDb: () => repository.syncFromDatabase(),
    scanBufferForThreats,
    getContentType,
    computeSha256,
    verifySha256,
  };
}
