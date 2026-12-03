import { BadRequestException } from '@nestjs/common';
import { PDFDocument } from 'pdf-lib';
import * as path from 'path';

export interface UploadedFileDto {
  originalname?: string;
  mimetype?: string;
  buffer: Buffer;
  size?: number;
}

const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'application/x-pdf']);
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 Megabytes
const MIN_FILE_SIZE_BYTES = 100; // Smallest plausible valid PDF is ~150-200 bytes

// Dangerous HTML/SVG/XML tags that must never appear in raw or header content
const DISGUISED_HTML_TAGS_REGEX =
  /<(?:\!DOCTYPE\s+html|html|script|svg|iframe|embed|object|body|applet)[\s>]/i;

// Dangerous PDF active content and executable action dictionaries
const EXECUTABLE_PDF_ACTIONS_REGEX =
  /\/JavaScript\b|\/JS\b|\/Launch\b|\/SubmitForm\b|\/ImportData\b|\/RichMedia\b/i;

/**
 * Validates an uploaded PDF file strictly against structural, grammatical,
 * and security criteria to eliminate Stored XSS, polyglot uploads, and executable payload embedding.
 *
 * Requirements:
 * 1. File buffer integrity and size boundaries (100 B - 15 MB).
 * 2. Mandatory .pdf file extension.
 * 3. Mandatory application/pdf MIME type.
 * 4. Magic byte header (%PDF-1.x / %PDF-2.x).
 * 5. EOF trailer marker (%%EOF).
 * 6. Polyglot HTML/SVG/script injection rejection.
 * 7. Active executable actions rejection (/JavaScript, /JS, /Launch).
 * 8. Structural PDF grammar parsing via pdf-lib.
 * 9. Minimum page count >= 1 and encryption rejection.
 */
export async function validatePdfUpload(file: UploadedFileDto): Promise<void> {
  if (!file || !file.buffer || !Buffer.isBuffer(file.buffer)) {
    throw new BadRequestException('Veuillez fournir un fichier binaire valide.');
  }

  // 1. File size verification
  const byteLength = file.buffer.length;
  if (byteLength < MIN_FILE_SIZE_BYTES) {
    throw new BadRequestException(
      'Fichier invalide : la taille minimale requise pour un document PDF authentique est de 100 octets.',
    );
  }

  if (byteLength > MAX_FILE_SIZE_BYTES) {
    throw new BadRequestException('La taille du fichier ne peut excéder 15 Mo.');
  }

  // 2. Strict file extension check (mandatory .pdf)
  const originalname = file.originalname?.trim() || '';
  if (!originalname.toLowerCase().endsWith('.pdf')) {
    throw new BadRequestException(
      'Extension de fichier non autorisée : seuls les fichiers portant l’extension .pdf sont acceptés.',
    );
  }

  // 3. Strict MIME type check (mandatory application/pdf)
  const clientMime = file.mimetype?.trim().toLowerCase() || '';
  if (!ALLOWED_MIME_TYPES.has(clientMime)) {
    throw new BadRequestException(
      'Type MIME non autorisé : le fichier doit obligatoirement être déclaré comme application/pdf.',
    );
  }

  // 4. PDF Magic Byte Header verification (%PDF-1.x / %PDF-2.x)
  const headerAscii = file.buffer.subarray(0, 8).toString('ascii');
  if (!headerAscii.startsWith('%PDF-1.') && !headerAscii.startsWith('%PDF-2.')) {
    throw new BadRequestException(
      'En-tête PDF invalide : le document ne commence pas par une signature PDF standard (%PDF-1.x ou %PDF-2.x).',
    );
  }

  // 5. EOF Trailer Marker verification (%%EOF within last 1024 bytes)
  const tailSearchBytes = Math.min(1024, byteLength);
  const tailLatin1 = file.buffer.subarray(byteLength - tailSearchBytes).toString('latin1');
  if (!tailLatin1.includes('%%EOF')) {
    throw new BadRequestException(
      'Document PDF incomplet ou corrompu : marqueur de fin de fichier (%%EOF) manquant.',
    );
  }

  // 6. Polyglot HTML/SVG and script detection in raw streams/headers
  const rawContent = file.buffer.toString('latin1');
  if (DISGUISED_HTML_TAGS_REGEX.test(rawContent)) {
    throw new BadRequestException(
      'Contenu non autorisé détecté : les balises HTML, SVG ou scripts sont formellement interdits dans les documents PDF.',
    );
  }

  // 7. Rejection of executable active content (PDF JavaScript, Launch actions, form submissions)
  if (EXECUTABLE_PDF_ACTIONS_REGEX.test(rawContent)) {
    throw new BadRequestException(
      'Document non conforme : le PDF contient des scripts actifs (/JavaScript) ou des actions exécutables (/Launch) non autorisés.',
    );
  }

  // 8. Deep structural PDF parsing using pdf-lib
  let pdfDoc: PDFDocument;
  try {
    pdfDoc = await PDFDocument.load(file.buffer, {
      ignoreEncryption: false,
      throwOnInvalidObject: true,
    });
  } catch (err: any) {
    throw new BadRequestException(
      `Structure du document PDF corrompue ou non conforme aux spécifications ISO 32000 : ${err?.message || 'Erreur d’analyse'}`,
    );
  }

  // 9. Page count and encryption verification
  if (pdfDoc.isEncrypted) {
    throw new BadRequestException(
      'Document PDF non accepté : les documents chiffrés ou protégés par mot de passe ne peuvent être audités.',
    );
  }

  const pageCount = pdfDoc.getPageCount();
  if (pageCount < 1) {
    throw new BadRequestException(
      'Document PDF invalide : le fichier ne comporte aucune page exploitable.',
    );
  }
}

/**
 * Sanitizes an original filename to prevent path traversal, control character injection,
 * and filename-based attacks, guaranteeing a safe, canonical .pdf name.
 */
export function sanitizePdfFilename(
  originalFilename?: string,
  fallback = 'document.pdf',
): string {
  if (!originalFilename) return fallback;

  // Extract basename to neutralize any directory separators (Unix / and Windows \)
  const base = path.basename(originalFilename);

  // Strip null bytes and non-printable control characters first
  let cleaned = base.replace(/[\0\x00-\x1F\x7F]/g, '');

  // Replace invalid / dangerous characters with underscore
  cleaned = cleaned.replace(/[^a-zA-Z0-9._-]/g, '_').trim();

  // Ensure extension is strictly .pdf
  if (!cleaned.toLowerCase().endsWith('.pdf')) {
    cleaned += '.pdf';
  }

  // Enforce reasonable length constraint
  if (cleaned.length > 120) {
    cleaned = cleaned.slice(0, 116) + '.pdf';
  }

  return cleaned || fallback;
}
