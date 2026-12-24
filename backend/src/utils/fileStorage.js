import fs from 'fs';
import path from 'path';
import { Jimp, JimpMime } from 'jimp';
import pool from '../config/db.js';
import { UPLOAD_ROOT } from '../middleware/uploadMiddleware.js';

const CHUNK_SIZE = 768 * 1024; // 768 KB per chunk (safely under TiDB 6MB row limit)
const PUBLIC_FOLDERS = new Set(['artworks', 'avatars', 'slips', 'refs', 'drafts', 'banners']);
const THUMB_MAX_WIDTH = 520;
const thumbMemoryCache = new Map();

let tablesReadyPromise = null;

export const ensureStorageTables = () => {
  if (!tablesReadyPromise) {
    tablesReadyPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS uploaded_files (
          storage_key VARCHAR(255) NOT NULL PRIMARY KEY,
          mime_type VARCHAR(100) NOT NULL DEFAULT 'image/png',
          size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
          chunk_count INT UNSIGNED NOT NULL DEFAULT 1,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS uploaded_file_chunks (
          storage_key VARCHAR(255) NOT NULL,
          chunk_index INT UNSIGNED NOT NULL,
          chunk_data MEDIUMBLOB NOT NULL,
          PRIMARY KEY (storage_key, chunk_index)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    })().catch((err) => {
      tablesReadyPromise = null;
      throw err;
    });
  }
  return tablesReadyPromise;
};

const guessMimeType = (filename, fallback = 'image/png') => {
  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return fallback;
};

/**
 * Persists an uploaded Multer file into TiDB/MySQL in 768KB chunks so it
 * survives ephemeral server restarts/redeploys (e.g., Render Free tier).
 */
export const persistUploadedFile = async (storageKey, file) => {
  if (!file?.path || !storageKey) return;
  const cleanKey = storageKey.replace(/^\/+/, '');
  const buffer = await fs.promises.readFile(file.path);
  const mimeType = file.mimetype || guessMimeType(file.filename);
  const chunkCount = Math.max(1, Math.ceil(buffer.length / CHUNK_SIZE));

  await ensureStorageTables();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute('DELETE FROM uploaded_file_chunks WHERE storage_key = ?', [cleanKey]);
    await conn.execute(
      `INSERT INTO uploaded_files (storage_key, mime_type, size_bytes, chunk_count)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         mime_type = VALUES(mime_type),
         size_bytes = VALUES(size_bytes),
         chunk_count = VALUES(chunk_count),
         created_at = CURRENT_TIMESTAMP`,
      [cleanKey, mimeType, buffer.length, chunkCount]
    );

    for (let i = 0; i < chunkCount; i++) {
      const slice = buffer.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      await conn.execute(
        'INSERT INTO uploaded_file_chunks (storage_key, chunk_index, chunk_data) VALUES (?, ?, ?)',
        [cleanKey, i, slice]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

/**
 * Loads a previously persisted file buffer from TiDB/MySQL and optionally warms local disk cache.
 */
export const loadPersistedFile = async (storageKey, { warmCache = true } = {}) => {
  const cleanKey = String(storageKey || '').replace(/^\/+/, '');
  if (!cleanKey) return null;

  await ensureStorageTables();

  const [metaRows] = await pool.execute(
    'SELECT mime_type FROM uploaded_files WHERE storage_key = ? LIMIT 1',
    [cleanKey]
  );
  if (metaRows.length === 0) return null;

  const [chunkRows] = await pool.execute(
    'SELECT chunk_data FROM uploaded_file_chunks WHERE storage_key = ? ORDER BY chunk_index ASC',
    [cleanKey]
  );
  if (chunkRows.length === 0) return null;

  const buffer = Buffer.concat(chunkRows.map((r) => Buffer.from(r.chunk_data)));
  const mimeType = metaRows[0].mime_type || guessMimeType(cleanKey);

  if (warmCache) {
    const cachePath = path.resolve(UPLOAD_ROOT, cleanKey);
    if (cachePath.startsWith(UPLOAD_ROOT)) {
      fs.promises
        .mkdir(path.dirname(cachePath), { recursive: true })
        .then(() => fs.promises.writeFile(cachePath, buffer))
        .catch(() => {});
    }
  }

  return { mimeType, buffer };
};

const createOrLoadThumbnail = async (folder, filename) => {
  const cacheKey = `${folder}/${filename}`;
  if (thumbMemoryCache.has(cacheKey)) {
    return thumbMemoryCache.get(cacheKey);
  }

  const diskPath = path.resolve(UPLOAD_ROOT, folder, filename);
  let sourceBuf = null;
  if (diskPath.startsWith(UPLOAD_ROOT) && fs.existsSync(diskPath)) {
    sourceBuf = await fs.promises.readFile(diskPath);
  } else {
    const persisted = await loadPersistedFile(cacheKey);
    if (persisted?.buffer) sourceBuf = persisted.buffer;
  }

  if (!sourceBuf) return null;

  try {
    const image = await Jimp.fromBuffer(sourceBuf);
    if (image.bitmap.width > THUMB_MAX_WIDTH) {
      image.resize({ w: THUMB_MAX_WIDTH });
    }
    const thumbBuf = await image.getBuffer(JimpMime.jpeg, { quality: 78 });
    const result = { mimeType: 'image/jpeg', buffer: thumbBuf };
    if (thumbMemoryCache.size > 150) {
      const firstKey = thumbMemoryCache.keys().next().value;
      thumbMemoryCache.delete(firstKey);
    }
    thumbMemoryCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
};

/**
 * Intercepts /uploads/:folder/:filename?thumb=1 before express.static so cards load lightweight thumbnails.
 */
export const serveThumbIfRequested = async (req, res, next) => {
  try {
    if (req.query.thumb !== '1') return next();
    const folder = String(req.params.folder || '');
    const filename = String(req.params.filename || '');
    if (folder !== 'artworks' && folder !== 'avatars') return next();
    if (!filename || path.basename(filename) !== filename) return next();

    const thumb = await createOrLoadThumbnail(folder, filename);
    if (!thumb) return next();

    res.setHeader('Content-Type', thumb.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.send(thumb.buffer);
  } catch {
    return next();
  }
};

/**
 * Express fallback handler for /uploads/:folder/:filename when file is absent from ephemeral disk.
 */
export const servePersistedUpload = async (req, res, next) => {
  try {
    const folder = String(req.params.folder || '');
    const filename = String(req.params.filename || '');

    if (!PUBLIC_FOLDERS.has(folder) || !filename || path.basename(filename) !== filename) {
      return next();
    }

    const file = await loadPersistedFile(`${folder}/${filename}`);
    if (!file) {
      return next();
    }

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.send(file.buffer);
  } catch (err) {
    return next(err);
  }
};

/**
 * Sends a protected file download from local disk or persisted MySQL storage fallback.
 */
export const sendProtectedDownload = async (res, rawPath, downloadFilename, missingMessage) => {
  const relativePath = String(rawPath || '').replace(/^\/?uploads\//, '');
  const fullPath = path.resolve(UPLOAD_ROOT, relativePath);
  if (!fullPath.startsWith(UPLOAD_ROOT)) {
    return res.status(404).json({ success: false, message: missingMessage });
  }

  if (fs.existsSync(fullPath)) {
    const ext = path.extname(fullPath) || '.png';
    return res.download(fullPath, `${downloadFilename}${ext}`);
  }

  const persisted = await loadPersistedFile(relativePath);
  if (!persisted) {
    return res.status(404).json({ success: false, message: missingMessage });
  }

  const ext = path.extname(relativePath) || (persisted.mimeType === 'image/jpeg' ? '.jpg' : '.png');
  const fullDownloadName = `${downloadFilename}${ext}`;
  res.setHeader('Content-Type', persisted.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fullDownloadName)}`);
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  return res.send(persisted.buffer);
};
