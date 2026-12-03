import { BadRequestException } from '@nestjs/common';
import * as path from 'path';
import type { UploadedFileDto } from './pdf-validator.js';

/** Image formats accepted for scanned documents. */
export const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': { ext: 'jpg', extensions: ['jpg', 'jpeg'] },
  'image/png': { ext: 'png', extensions: ['png'] },
  'image/webp': { ext: 'webp', extensions: ['webp'] },
} as const;

export type AllowedImageMime = keyof typeof ALLOWED_IMAGE_TYPES;

/** MIME types that may be streamed back (images + legacy PDFs uploaded before the switch). */
export const STREAMABLE_MIME_TYPES = new Set<string>([
  ...Object.keys(ALLOWED_IMAGE_TYPES),
  'application/pdf',
]);

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const MIN_FILE_SIZE_BYTES = 100;

/** Detects the real image type from magic bytes (never trusts the client). */
function detectImageMime(buf: Buffer): AllowedImageMime | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * Validates an uploaded scan image (JPG / JPEG / PNG / WEBP).
 * Checks size, extension, declared MIME and the real magic bytes, which must all agree.
 * Returns the canonical MIME type and file extension to store.
 */
export function validateImageUpload(file: UploadedFileDto): {
  mimeType: AllowedImageMime;
  ext: string;
} {
  if (!file || !file.buffer || !Buffer.isBuffer(file.buffer)) {
    throw new BadRequestException('Veuillez fournir un fichier image valide.');
  }

  const size = file.buffer.length;
  if (size < MIN_FILE_SIZE_BYTES) {
    throw new BadRequestException('Fichier invalide : image vide ou corrompue.');
  }
  if (size > MAX_FILE_SIZE_BYTES) {
    throw new BadRequestException('La taille du fichier ne peut excéder 15 Mo.');
  }

  const detected = detectImageMime(file.buffer);
  if (!detected) {
    throw new BadRequestException(
      'Format non autorisé : seules les images JPG, JPEG, PNG ou WEBP sont acceptées.',
    );
  }

  const ext = path.extname(file.originalname?.trim() || '').slice(1).toLowerCase();
  const allowedExts: readonly string[] = ALLOWED_IMAGE_TYPES[detected].extensions;
  if (!allowedExts.includes(ext)) {
    throw new BadRequestException(
      'Extension incohérente : l’extension du fichier ne correspond pas au contenu réel de l’image.',
    );
  }

  const clientMime = (file.mimetype || '').trim().toLowerCase();
  const normalizedClientMime = clientMime === 'image/jpg' ? 'image/jpeg' : clientMime;
  if (normalizedClientMime && normalizedClientMime !== detected) {
    throw new BadRequestException(
      'Type MIME incohérent : le type déclaré ne correspond pas au contenu réel de l’image.',
    );
  }

  return { mimeType: detected, ext: ALLOWED_IMAGE_TYPES[detected].ext };
}

/**
 * Sanitizes an original filename (path traversal, control chars, odd characters)
 * and forces the given extension.
 */
export function sanitizeFilename(originalFilename: string | undefined, ext: string, fallbackBase = 'document'): string {
  const base = path.basename(originalFilename || '').replace(/[\0\x00-\x1F\x7F]/g, '');
  let stem = base.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9._-]/g, '_').trim();
  if (!stem) stem = fallbackBase;
  if (stem.length > 110) stem = stem.slice(0, 110);
  return `${stem}.${ext}`;
}
