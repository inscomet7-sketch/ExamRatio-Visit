import fs from 'node:fs';
import path from 'node:path';

export const IS_VERCEL =
  process.env.VERCEL === '1' ||
  process.env.VERCEL === 'true' ||
  process.env.EXAMRATIO_SERVERLESS === '1';

export const BUNDLE_DATA_DIR = path.resolve(process.cwd(), 'data');
export const DATA_ROOT = IS_VERCEL
  ? path.resolve('/tmp', 'examratio-data')
  : BUNDLE_DATA_DIR;

export const DB_PATH = path.join(DATA_ROOT, 'examratio.db');
export const UPLOADS_DIR = path.join(DATA_ROOT, 'uploads');
export const AVATAR_UPLOADS_DIR = path.join(UPLOADS_DIR, 'avatars');
export const BATCH_UPLOADS_DIR = path.join(UPLOADS_DIR, 'batches');
export const PYQ_PDF_DIR = path.join(DATA_ROOT, 'pyq_pdfs');
export const PYQ_ANSWER_KEY_DIR = path.join(PYQ_PDF_DIR, 'answer_keys');
export const BOOK_PDF_DIR = path.join(DATA_ROOT, 'book_pdfs');
export const SHORT_NOTES_PDF_DIR = path.join(DATA_ROOT, 'short_notes_pdfs');
export const STUDY_PDF_DIR = path.join(DATA_ROOT, 'study_pdfs');
export const CA_PDF_DIR = path.join(DATA_ROOT, 'ca_pdfs');
export const BACKUP_DIR = path.join(DATA_ROOT, 'backups');

export function ensureDataDirectories(): void {
  const dirs = [
    DATA_ROOT,
    UPLOADS_DIR,
    AVATAR_UPLOADS_DIR,
    BATCH_UPLOADS_DIR,
    PYQ_PDF_DIR,
    PYQ_ANSWER_KEY_DIR,
    BOOK_PDF_DIR,
    SHORT_NOTES_PDF_DIR,
    STUDY_PDF_DIR,
    CA_PDF_DIR,
    BACKUP_DIR,
  ];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function copyDirRecursiveIfMissing(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursiveIfMissing(srcPath, destPath);
    } else if (!fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

export function ensureWritableDatabase(): string {
  ensureDataDirectories();
  if (IS_VERCEL) {
    const bundledDb = path.join(BUNDLE_DATA_DIR, 'examratio.db');
    if (!fs.existsSync(DB_PATH) && fs.existsSync(bundledDb)) {
      fs.copyFileSync(bundledDb, DB_PATH);
    }
    const bundledUploads = path.join(BUNDLE_DATA_DIR, 'uploads');
    if (fs.existsSync(bundledUploads)) {
      copyDirRecursiveIfMissing(bundledUploads, UPLOADS_DIR);
    }
  }
  return DB_PATH;
}
