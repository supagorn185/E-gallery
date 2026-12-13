import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOAD_ROOT = path.resolve(__dirname, '../../uploads');

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg']);
const MAX_BYTES = 15 * 1024 * 1024; // 15MB

const imageFilter = (_req, file, cb) => {
  if (ALLOWED_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('รองรับเฉพาะไฟล์ภาพ PNG และ JPG เท่านั้น');
    err.statusCode = 400;
    cb(err, false);
  }
};

const makeFilename = (file) => {
  const ext = path.extname(file.originalname).toLowerCase() || '.png';
  return `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
};

const makeSingleStorage = (subDir) =>
  multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dest = path.join(UPLOAD_ROOT, subDir);
      fs.mkdirSync(dest, { recursive: true });
      cb(null, dest);
    },
    filename: (_req, file, cb) => cb(null, makeFilename(file)),
  });

export const uploadAvatar = multer({
  storage: makeSingleStorage('avatars'),
  fileFilter: imageFilter,
  limits: { fileSize: MAX_BYTES },
}).single('avatar');

export const uploadSlip = multer({
  storage: makeSingleStorage('slips'),
  fileFilter: imageFilter,
  limits: { fileSize: MAX_BYTES },
}).single('slip');

export const uploadBanner = multer({
  storage: makeSingleStorage('banners'),
  fileFilter: imageFilter,
  limits: { fileSize: MAX_BYTES },
}).single('image');

export const uploadRefs = multer({
  storage: makeSingleStorage('refs'),
  fileFilter: imageFilter,
  limits: { fileSize: MAX_BYTES },
}).array('references', 6);

export const uploadArtworkFiles = multer({
  storage: multer.diskStorage({
    destination: (_req, file, cb) => {
      const subDir = file.fieldname === 'artwork_file' ? 'files' : 'artworks';
      const dest = path.join(UPLOAD_ROOT, subDir);
      fs.mkdirSync(dest, { recursive: true });
      cb(null, dest);
    },
    filename: (_req, file, cb) => cb(null, makeFilename(file)),
  }),
  fileFilter: imageFilter,
  limits: { fileSize: MAX_BYTES },
}).fields([
  { name: 'preview', maxCount: 1 },
  { name: 'artwork_file', maxCount: 1 },
]);

export const uploadCommissionWork = multer({
  storage: multer.diskStorage({
    destination: (_req, file, cb) => {
      const subDir = file.fieldname === 'final_file' ? 'finals' : 'drafts';
      const dest = path.join(UPLOAD_ROOT, subDir);
      fs.mkdirSync(dest, { recursive: true });
      cb(null, dest);
    },
    filename: (_req, file, cb) => cb(null, makeFilename(file)),
  }),
  fileFilter: imageFilter,
  limits: { fileSize: MAX_BYTES },
}).fields([
  { name: 'draft_file', maxCount: 1 },
  { name: 'final_file', maxCount: 1 },
]);
