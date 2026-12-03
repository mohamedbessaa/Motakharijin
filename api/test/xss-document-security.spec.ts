import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PDFDocument } from 'pdf-lib';
import {
  validatePdfUpload,
  sanitizePdfFilename,
} from '../src/documents/pdf-validator.js';
import { DocumentsController } from '../src/documents/documents.controller.js';
import { DegreeLevel, Role } from '@prisma/client';

describe('PDF Security Validation & Upload Hardening (XSS-001 & XSS-003)', () => {
  // Helper to generate a valid PDF buffer via pdf-lib
  async function createValidPdfBuffer(pageCount = 1): Promise<Buffer> {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pageCount; i++) {
      const page = doc.addPage([595, 842]);
      page.drawText(`Page ${i + 1} - Université de la Formation Continue`, { x: 50, y: 800 });
    }
    const bytes = await doc.save();
    return Buffer.from(bytes);
  }

  describe('1. validatePdfUpload - Extension & MIME type validation', () => {
    it('should reject file with non-pdf extension even if MIME is application/pdf', async () => {
      const validBuffer = await createValidPdfBuffer();
      await expect(
        validatePdfUpload({
          originalname: 'payload.html',
          mimetype: 'application/pdf',
          buffer: validBuffer,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject file with pdf extension if MIME is text/html (Forged MIME)', async () => {
      const validBuffer = await createValidPdfBuffer();
      await expect(
        validatePdfUpload({
          originalname: 'legitimate_name.pdf',
          mimetype: 'text/html',
          buffer: validBuffer,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject file with pdf extension if MIME is image/svg+xml (Forged SVG)', async () => {
      const validBuffer = await createValidPdfBuffer();
      await expect(
        validatePdfUpload({
          originalname: 'document.pdf',
          mimetype: 'image/svg+xml',
          buffer: validBuffer,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject file without originalname or mimetype', async () => {
      const validBuffer = await createValidPdfBuffer();
      await expect(
        validatePdfUpload({
          buffer: validBuffer,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('2. validatePdfUpload - Buffer bounds & Magic Bytes', () => {
    it('should reject empty or tiny buffer (< 100 bytes)', async () => {
      await expect(
        validatePdfUpload({
          originalname: 'tiny.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4\n%%EOF'),
        }),
      ).rejects.toThrow(/taille minimale requise/);
    });

    it('should reject file exceeding 15MB limit', async () => {
      // Create a mock large buffer without allocating actual memory
      const largeBuffer = Buffer.alloc(15 * 1024 * 1024 + 1);
      largeBuffer.write('%PDF-1.4', 0);
      await expect(
        validatePdfUpload({
          originalname: 'large.pdf',
          mimetype: 'application/pdf',
          buffer: largeBuffer,
        }),
      ).rejects.toThrow(/ne peut excéder 15 Mo/);
    });

    it('should reject file with invalid magic bytes header', async () => {
      const content = Buffer.from(
        'NOT_PDF_HEADER_123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890\n%%EOF',
      );
      await expect(
        validatePdfUpload({
          originalname: 'invalid.pdf',
          mimetype: 'application/pdf',
          buffer: content,
        }),
      ).rejects.toThrow(/En-tête PDF invalide/);
    });

    it('should reject file missing %%EOF trailer marker in the last 1024 bytes', async () => {
      const validBuffer = await createValidPdfBuffer();
      // Slice off the %%EOF trailer
      const strippedBuffer = validBuffer.subarray(0, validBuffer.length - 15);
      await expect(
        validatePdfUpload({
          originalname: 'truncated.pdf',
          mimetype: 'application/pdf',
          buffer: strippedBuffer,
        }),
      ).rejects.toThrow(/marqueur de fin de fichier \(%%EOF\) manquant/);
    });
  });

  describe('3. validatePdfUpload - Polyglot Injection Rejection', () => {
    it('should reject Polyglot HTML disguised with %PDF- header', async () => {
      // Must be >= 100 bytes to reach the content scanner
      const polyglotHtml = Buffer.from(
        '%PDF-1.4\n<!DOCTYPE html><html><head><title>Exploit</title></head><body><script>alert("XSS")</script></body></html>\n%%EOF',
      );
      await expect(
        validatePdfUpload({
          originalname: 'polyglot.pdf',
          mimetype: 'application/pdf',
          buffer: polyglotHtml,
        }),
      ).rejects.toThrow(/Contenu non autorisé détecté/);
    });

    it('should reject Polyglot SVG disguised with %PDF- header', async () => {
      const polyglotSvg = Buffer.from(
        '%PDF-1.4\n<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><script>alert("XSS")</script><rect width="50" height="50"/></svg>\n%%EOF',
      );
      await expect(
        validatePdfUpload({
          originalname: 'vector_polyglot.pdf',
          mimetype: 'application/pdf',
          buffer: polyglotSvg,
        }),
      ).rejects.toThrow(/Contenu non autorisé détecté/);
    });

    it('should reject HTML iframe or embed injections disguised in PDF', async () => {
      const iframePayload = Buffer.from(
        '%PDF-1.4\n<iframe src="javascript:alert(1)" width="500" height="500"></iframe><embed src="malicious.swf"></embed>\n%%EOF',
      );
      await expect(
        validatePdfUpload({
          originalname: 'iframe.pdf',
          mimetype: 'application/pdf',
          buffer: iframePayload,
        }),
      ).rejects.toThrow(/Contenu non autorisé détecté/);
    });
  });

  describe('4. validatePdfUpload - Active Executable Actions Rejection', () => {
    it('should reject PDF containing embedded /JavaScript actions', async () => {
      const pdfWithJs = Buffer.from(
        '%PDF-1.4\n' +
        '1 0 obj<</Type/Catalog/Pages 2 0 R/OpenAction 5 0 R>>endobj\n' +
        '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
        '3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<<>>/Contents 4 0 R>>endobj\n' +
        '4 0 obj<</Length 12>>stream\nBT ET\nendstream\nendobj\n' +
        '5 0 obj<</Type/Action/S/JavaScript/JS (app.alert("PWNED"))>>endobj\n' +
        'xref\n' +
        '0 6\n' +
        '0000000000 65535 f\n' +
        '0000000009 00000 n\n' +
        '0000000069 00000 n\n' +
        '0000000126 00000 n\n' +
        '0000000227 00000 n\n' +
        '0000000289 00000 n\n' +
        'trailer<</Size 6/Root 1 0 R>>\n' +
        'startxref\n' +
        '366\n' +
        '%%EOF',
      );
      await expect(
        validatePdfUpload({
          originalname: 'exploit_action.pdf',
          mimetype: 'application/pdf',
          buffer: pdfWithJs,
        }),
      ).rejects.toThrow(/scripts actifs \(\/JavaScript\)/);
    });

    it('should reject PDF containing /Launch executable action', async () => {
      const pdfWithLaunch = Buffer.from(
        '%PDF-1.4\n' +
        '1 0 obj<</Type/Catalog/Pages 2 0 R/OpenAction 5 0 R>>endobj\n' +
        '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
        '3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Resources<<>>/Contents 4 0 R>>endobj\n' +
        '4 0 obj<</Length 12>>stream\nBT ET\nendstream\nendobj\n' +
        '5 0 obj<</Type/Action/S/Launch/F (calc.exe)>>endobj\n' +
        'xref\n' +
        '0 6\n' +
        '0000000000 65535 f\n' +
        '0000000009 00000 n\n' +
        '0000000069 00000 n\n' +
        '0000000126 00000 n\n' +
        '0000000227 00000 n\n' +
        '0000000289 00000 n\n' +
        'trailer<</Size 6/Root 1 0 R>>\n' +
        'startxref\n' +
        '354\n' +
        '%%EOF',
      );
      await expect(
        validatePdfUpload({
          originalname: 'launch.pdf',
          mimetype: 'application/pdf',
          buffer: pdfWithLaunch,
        }),
      ).rejects.toThrow(/actions exécutables \(\/Launch\)/);
    });
  });

  describe('5. validatePdfUpload - Legitimate Academic PDF Pass', () => {
    it('should cleanly accept a legitimate multi-page academic PDF', async () => {
      const validBuffer = await createValidPdfBuffer(3);
      await expect(
        validatePdfUpload({
          originalname: 'releve_de_notes_l3.pdf',
          mimetype: 'application/pdf',
          buffer: validBuffer,
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('6. sanitizePdfFilename', () => {
    it('should strip path traversal components', () => {
      expect(sanitizePdfFilename('../../../etc/passwd')).toBe('passwd.pdf');
      expect(sanitizePdfFilename('..\\..\\windows\\system32\\cmd.exe')).toBe('cmd.exe.pdf');
    });

    it('should strip null bytes and control characters', () => {
      expect(sanitizePdfFilename('exploit\0.pdf.exe')).toBe('exploit.pdf.exe.pdf');
    });

    it('should replace special and unsafe characters with underscore', () => {
      expect(sanitizePdfFilename('diploma<script>:test.pdf')).toBe('diploma_script__test.pdf');
    });

    it('should append .pdf extension if missing', () => {
      expect(sanitizePdfFilename('attestation')).toBe('attestation.pdf');
    });
  });

  describe('7. Stream Document Headers & Content Security Policy (XSS-003)', () => {
    let controller: DocumentsController;
    let mockPrisma: any;
    let mockDocumentsService: any;

    beforeEach(() => {
      mockPrisma = {
        student: { findUnique: vi.fn() },
        auditorScope: { findMany: vi.fn() },
      };
      mockDocumentsService = {
        getDocumentFile: vi.fn(),
      };
      controller = new DocumentsController(mockDocumentsService, mockPrisma);
    });

    it('should stream document with hardcoded application/pdf and strict CSP', async () => {
      const mockPdfBuffer = Buffer.from('%PDF-1.4\nMinimal\n%%EOF');
      mockDocumentsService.getDocumentFile.mockResolvedValue({
        document: {
          id: 'doc-uuid-1',
          mimeType: 'text/html', // Even if database has anomalous mimeType
          originalFilename: 'test_doc.pdf',
          student: {
            id: 100,
            matricule: 'MAT100',
            centerId: 5,
            level: DegreeLevel.L3,
          },
        },
        fileBuffer: mockPdfBuffer,
      });

      const setHeaderMock = vi.fn();
      const removeHeaderMock = vi.fn();
      const endMock = vi.fn();
      const mockRes = {
        setHeader: setHeaderMock,
        removeHeader: removeHeaderMock,
        end: endMock,
      };

      const user = {
        id: 1,
        role: Role.CENTRAL_ADMIN,
      };

      await controller.streamDocument('100', 'doc-uuid-1', user, mockRes);

      // Verify Content-Type is unconditionally application/pdf
      expect(setHeaderMock).toHaveBeenCalledWith('Content-Type', 'application/pdf');

      // Verify X-Content-Type-Options: nosniff
      expect(setHeaderMock).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');

      // Verify strict CSP
      expect(setHeaderMock).toHaveBeenCalledWith(
        'Content-Security-Policy',
        "default-src 'none'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
      );

      // Verify Content-Disposition inline with safe filename
      expect(setHeaderMock).toHaveBeenCalledWith(
        'Content-Disposition',
        'inline; filename="test_doc.pdf"',
      );

      // Verify cache headers: private browser cache only (documents are immutable per id)
      expect(setHeaderMock).toHaveBeenCalledWith('Cache-Control', 'private, max-age=28800, immutable');
      expect(setHeaderMock).toHaveBeenCalledWith('Vary', 'Cookie');

      expect(endMock).toHaveBeenCalledWith(mockPdfBuffer);
    });

    it('should answer 304 without body when the browser already has the same document (ETag)', async () => {
      const mockPdfBuffer = Buffer.from('%PDF-1.4 Minimal %%EOF');
      mockDocumentsService.getDocumentFile.mockResolvedValue({
        document: {
          id: 'doc-uuid-1',
          mimeType: 'image/jpeg',
          originalFilename: 'scan.jpg',
          sha256: 'abc123',
          student: { id: 100, matricule: 'MAT100', centerId: 5, level: DegreeLevel.L3 },
        },
        fileBuffer: mockPdfBuffer,
      });
      const setHeaderMock = vi.fn();
      const endMock = vi.fn();
      const mockRes: any = {
        setHeader: setHeaderMock,
        removeHeader: vi.fn(),
        end: endMock,
        req: { headers: { 'if-none-match': '"abc123"' } },
      };
      await controller.streamDocument('100', 'doc-uuid-1', { id: 1, role: Role.CENTRAL_ADMIN }, mockRes);
      expect(setHeaderMock).toHaveBeenCalledWith('ETag', '"abc123"');
      expect(mockRes.statusCode).toBe(304);
      expect(endMock).toHaveBeenCalledWith();
    });

    it('should enforce center isolation on document stream (403 for other center operator)', async () => {
      mockDocumentsService.getDocumentFile.mockResolvedValue({
        document: {
          id: 'doc-uuid-2',
          student: { id: 100, centerId: 5, level: DegreeLevel.L3 },
        },
        fileBuffer: Buffer.from('%PDF-1.4\n%%EOF'),
      });

      const user = {
        id: 2,
        role: Role.CENTER_LICENCE,
        centerId: 6, // Different center!
      };

      await expect(
        controller.streamDocument('100', 'doc-uuid-2', user, {} as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject document streaming if document does not belong to specified student', async () => {
      mockDocumentsService.getDocumentFile.mockResolvedValue({
        document: {
          id: 'doc-uuid-3',
          student: { id: 999, centerId: 5, level: DegreeLevel.L3 }, // Belongs to 999, not 100
        },
        fileBuffer: Buffer.from('%PDF-1.4\n%%EOF'),
      });

      const user = {
        id: 1,
        role: Role.CENTRAL_ADMIN,
      };

      await expect(
        controller.streamDocument('100', 'doc-uuid-3', user, {} as any),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
