'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  FileText,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { StudentDocument } from '@/lib/types';
import { getDocumentStreamUrl, formatBytes } from '@/lib/api';
import { getDocumentObjectUrl, isDocumentCached } from '@/lib/doc-cache';
import { useLanguage, localizeDocumentTypeName } from '@/lib/i18n';

interface QuickLookModalProps {
  document: StudentDocument | null;
  studentId: number;
  isOpen: boolean;
  onClose: () => void;
  hasRightSheet?: boolean;
}

export function QuickLookModal({
  document,
  studentId,
  isOpen,
  onClose,
  hasRightSheet = false,
}: QuickLookModalProps) {
  const { dir, isRtl, t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const targetStudentId = document ? document.studentId || studentId : studentId;
  const rawStreamUrl = document ? getDocumentStreamUrl(targetStudentId, document.id) : '';

  useEffect(() => {
    if (!isOpen || !rawStreamUrl) {
      setBlobUrl(null);
      return;
    }
    let cancelled = false;
    setIsLoading(!isDocumentCached(rawStreamUrl));

    // Shared in-memory cache: a document already shown in the grid opens instantly here
    getDocumentObjectUrl(rawStreamUrl)
      .then(({ url }) => {
        if (cancelled) return;
        setBlobUrl(url);
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load QuickLook stream:', err);
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, rawStreamUrl]);

  useEffect(() => {
    if (isOpen) {
      setZoom(100);
      setRotation(0);
    }
  }, [isOpen, document]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(z + 25, 250));
      if (e.key === '-') setZoom((z) => Math.max(z - 25, 50));
      if (e.key === 'r' || e.key === 'R') setRotation((r) => (r + 90) % 360);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !document || !mounted || typeof window === 'undefined' || !window.document?.body) {
    return null;
  }

  return createPortal(
    <div
      data-quicklook-modal="true"
      className={`fixed inset-y-0 ${isRtl ? 'right-0' : 'left-0'} z-[60] flex items-center justify-center p-3 sm:p-5 lg:p-6 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
        isFullscreen
          ? 'w-full z-[100]'
          : hasRightSheet
          ? 'w-full lg:w-[calc(100vw-42rem)]'
          : 'w-full'
      }`}
    >
      {/* Blurred overlay */}
      <div
        className={`fixed inset-0 transition-opacity animate-fadeIn ${
          hasRightSheet && !isFullscreen
            ? 'w-full lg:w-[calc(100vw-42rem)] bg-black/25 lg:bg-transparent pointer-events-auto'
            : 'bg-black/75 backdrop-blur-xl'
        }`}
        onClick={onClose}
      />

      {/* QuickLook window */}
      <div
        role="dialog"
        aria-modal="true"
        dir={dir}
        className={`relative z-10 w-full flex flex-col bg-white dark:bg-black rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] animate-scaleUp ${
          isFullscreen
            ? 'h-[98vh] max-w-[98vw]'
            : hasRightSheet
            ? 'h-[94vh] max-w-full'
            : 'h-[90vh] max-w-5xl'
        }`}
      >
        {/* QuickLook Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-50 dark:bg-zinc-950 border-b border-slate-200 dark:border-zinc-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#007AFF]/10 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF] shrink-0">
              <FileText className="w-5 h-5 stroke-[2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {document.originalFilename}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]">
                  v{document.version}
                </span>
                {document.isCurrent && (
                  <span className="px-1.5 py-0.2 rounded-full text-[9px] font-semibold bg-[#34C759]/15 text-[#248A3D] dark:bg-[#30D158]/20 dark:text-[#30D158]">
                    {t('currentVersionBadge')}
                  </span>
                )}
                {hasRightSheet && !isFullscreen && (
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#AF52DE]/10 text-[#AF52DE] border border-[#AF52DE]/20">
                    {t('splitPreviewBadge')}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {((isRtl
                  ? (document.documentType?.nameAr || localizeDocumentTypeName(document.documentType?.code, document.documentType?.nameFr))
                  : document.documentType?.nameFr) || t('scannedDocDefault'))} •{' '}
                <span dir="ltr" className="inline-block font-mono">
                  {formatBytes(document.sizeBytes)}
                </span>
              </p>
            </div>
          </div>

          {/* QuickLook Controls Toolbar */}
          <div className="flex items-center gap-2">

            {/* Zoom Out */}
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(z - 25, 50))}
              title={t('zoomOut')}
              className="w-8 h-8 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-[#636366] dark:text-[#AEAEB2] hover:text-[#1C1C1E] dark:hover:text-white active:scale-95 transition-all"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <span className="text-xs font-medium text-[#8E8E93] w-10 text-center select-none font-mono">
              {zoom}%
            </span>

            {/* Zoom In */}
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(z + 25, 250))}
              title={t('zoomIn')}
              className="w-8 h-8 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-[#636366] dark:text-[#AEAEB2] hover:text-[#1C1C1E] dark:hover:text-white active:scale-95 transition-all"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            {/* Rotate */}
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title={t('rotate90')}
              className="w-8 h-8 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-[#636366] dark:text-[#AEAEB2] hover:text-[#1C1C1E] dark:hover:text-white active:scale-95 transition-all"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={() => setIsFullscreen(!isFullscreen)}
              title={t('fullscreen')}
              className="w-8 h-8 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-[#636366] dark:text-[#AEAEB2] hover:text-[#1C1C1E] dark:hover:text-white active:scale-95 transition-all"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            {/* Download */}
            <a
              href={blobUrl || '#'}
              download={document.originalFilename}
              title={t('downloadOriginal')}
              className={`w-8 h-8 rounded-xl flex items-center justify-center bg-[#007AFF] text-white hover:bg-[#0066CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] active:scale-95 transition-all shadow-sm ${!blobUrl ? 'pointer-events-none opacity-50' : ''}`}
            >
              <Download className="w-4 h-4" />
            </a>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              title={t('close')}
              className="w-8 h-8 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-[#8E8E93] hover:text-[#1C1C1E] dark:hover:text-white active:scale-95 transition-all ms-1"
            >
              <X className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* QuickLook Document Canvas */}
        <div className="flex-1 bg-[#E5E5EA]/70 dark:bg-[#000000]/90 overflow-hidden p-2 sm:p-4 flex items-center justify-center">
          <div className="w-full h-full max-w-5xl max-h-full rounded-2xl bg-black shadow-2xl overflow-hidden border border-slate-200 dark:border-zinc-800 flex items-center justify-center">
            {isLoading ? (
              <div className="text-slate-400 text-sm">
                Chargement sécurisé du document...
              </div>
            ) : !blobUrl ? (
              <div className="text-rose-400 text-sm">
                Erreur lors du chargement du document
              </div>
            ) : document.mimeType.startsWith('image/') ? (
              <div
                style={{
                  transform: `scale(${zoom / 100}) rotate(${rotation}deg)`,
                  transformOrigin: 'center center',
                  transition: 'transform 0.2s cubic-bezier(0.32,0.72,0,1)',
                }}
                className="w-full h-full flex items-center justify-center overflow-auto p-4"
              >
                <img
                  src={blobUrl}
                  alt={document.originalFilename}
                  className="max-w-full max-h-full object-contain select-none"
                />
              </div>
            ) : (
              <iframe
                src={`${blobUrl}#toolbar=1&view=FitH`}
                title={document.originalFilename}
                className="w-full h-full border-0 bg-black min-h-[500px]"
              />
            )}
          </div>
        </div>

        {/* QuickLook Footer Metadata Bar */}
        <div className="flex items-center justify-between px-5 py-2.5 bg-slate-50 dark:bg-[#2C2C2E] border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              {t('uploadedOn')}{' '}
              {new Date(document.uploadedAt).toLocaleDateString(isRtl ? 'ar-DZ' : 'fr-DZ', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
            {document.uploadedBy && (
              <span>• {t('byUser')} {document.uploadedBy.fullName}</span>
            )}
          </div>
        </div>
      </div>
    </div>,
    window.document.body
  );
}
