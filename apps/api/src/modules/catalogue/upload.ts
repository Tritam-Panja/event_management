import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import sharp, { type Metadata } from 'sharp';
import rateLimit from 'express-rate-limit';
import { hasPermission, PERMISSIONS, type AuthUser, type UploadResponse } from '@celebration/shared';
import { writeAudit } from '../../lib/audit.js';
import { getEnv } from '../../lib/env.js';
import { ForbiddenError, RateLimitError, ValidationError } from '../../lib/errors.js';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_INPUT_PIXELS = 40_000_000; // 40 megapixels
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

export const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new RateLimitError('Too many uploads, please try again later'));
  },
});

export function getUploadRoot(uploadDir: string = getEnv().UPLOAD_DIR): string {
  return path.resolve(uploadDir);
}

export function resolveSafeUploadFile(uploadUrl: string, uploadDir?: string): string {
  const filename = uploadUrl.replace(/^\/uploads\//, '');
  if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    throw new ValidationError('Invalid upload path');
  }
  const root = getUploadRoot(uploadDir);
  const resolved = path.resolve(root, filename);
  if (!resolved.startsWith(root + path.sep)) {
    throw new ValidationError('Invalid upload path');
  }
  return resolved;
}

export async function assertUploadFileExists(
  uploadUrl: string | null | undefined,
  uploadDir?: string,
): Promise<void> {
  if (!uploadUrl) return;
  const filePath = resolveSafeUploadFile(uploadUrl, uploadDir);
  try {
    await fs.access(filePath);
  } catch {
    throw new ValidationError(`Uploaded file does not exist: ${uploadUrl}`);
  }
}

export async function deleteUploadFiles(
  urls: Array<string | null | undefined>,
  uploadDir?: string,
): Promise<void> {
  for (const url of urls) {
    if (!url) continue;
    try {
      const filePath = resolveSafeUploadFile(url, uploadDir);
      await fs.unlink(filePath);
    } catch {
      // Ignore missing files on cleanup
    }
  }
}

export async function processAndSaveUpload(
  actor: AuthUser,
  file: Express.Multer.File | undefined,
  uploadDir?: string,
): Promise<UploadResponse> {
  if (!hasPermission(actor.role, PERMISSIONS.CATALOGUE_EDIT_TEXT)) {
    throw new ForbiddenError(`Missing permission: ${PERMISSIONS.CATALOGUE_EDIT_TEXT}`);
  }

  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new ValidationError('Image file is required');
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(file.buffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      animated: false,
    }).metadata();
  } catch {
    throw new ValidationError('Invalid or unsupported image file');
  }

  if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
    throw new ValidationError('Only JPEG, PNG, and WebP images are allowed');
  }

  const root = getUploadRoot(uploadDir);
  await fs.mkdir(root, { recursive: true });

  const id = crypto.randomUUID();
  const mainFilename = `${id}.webp`;
  const thumbFilename = `${id}-thumb.webp`;

  // .rotate() auto-orients from EXIF before sharp strips all EXIF/GPS metadata by default
  await sharp(file.buffer, { limitInputPixels: MAX_INPUT_PIXELS, animated: false })
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(path.join(root, mainFilename));

  await sharp(file.buffer, { limitInputPixels: MAX_INPUT_PIXELS, animated: false })
    .rotate()
    .resize({ width: 400, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(path.join(root, thumbFilename));

  const result: UploadResponse = {
    url: `/uploads/${mainFilename}`,
    thumbUrl: `/uploads/${thumbFilename}`,
  };

  await writeAudit(actor.id, 'catalogue.upload', 'upload', id, result);

  return result;
}
