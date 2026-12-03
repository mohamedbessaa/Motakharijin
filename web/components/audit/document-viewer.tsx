'use client';

import React, { useState, useEffect } from 'react';
import { getDocumentObjectUrl, isDocumentCached } from '@/lib/doc-cache';

export interface DocumentViewerProps {
  documentUrl: string;
  title?: string;
  className?: string;
  mimeType?: string;
  /** Compact thumbnail mode: no padding, light background, small status text */
  bare?: boolean;
}

/**
 * Native Vector PDF Document Viewer
 * Renders raw PDF stream via browser-native embedding engine with full vector precision
 * and full native browser toolbar & zoom controls enabled (#toolbar=1&view=FitH).
 * Secure: Fetches the document stream with the HttpOnly session cookie (credentials: 'include');
 * no token is ever placed in the URL or readable by JavaScript.
 */
export function DocumentViewer({
  documentUrl,
  title = 'Document Viewer',
  className = '',
  mimeType,
  bare = false,
}: DocumentViewerProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!documentUrl) {
      setBlobUrl(null);
      return;
    }

    let cancelled = false;
    setIsLoading(!isDocumentCached(documentUrl));
    setHasError(false);

    // Shared in-memory cache (instant when already loaded or prefetched); the object URL is owned
    // by the cache, so it is not revoked when this viewer unmounts.
    getDocumentObjectUrl(documentUrl)
      .then(({ url }) => {
        if (cancelled) return;
        setBlobUrl(url);
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Document stream load error:', err);
        setHasError(true);
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [documentUrl]);

  if (!documentUrl) {
    return null;
  }

  if (isLoading) {
    return (
      <div className={`w-full h-full flex items-center justify-center ${bare ? 'bg-slate-100 dark:bg-zinc-900 text-[10px]' : 'bg-black text-sm'} text-slate-400 ${className}`}>
        {bare ? 'Chargement…' : 'Chargement sécurisé du document...'}
      </div>
    );
  }

  if (hasError || !blobUrl) {
    return (
      <div className={`w-full h-full flex items-center justify-center ${bare ? 'bg-slate-100 dark:bg-zinc-900 text-[10px]' : 'bg-black text-sm'} text-rose-400 ${className}`}>
        {bare ? 'Erreur de chargement' : 'Erreur lors du chargement sécurisé du document.'}
      </div>
    );
  }

  const isImage =
    mimeType?.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(documentUrl.split('?')[0]);

  if (isImage) {
    return (
      <div
        className={`w-full h-full flex items-center justify-center ${bare ? 'bg-slate-100 dark:bg-zinc-900 overflow-hidden' : 'bg-black overflow-auto p-4'} ${className}`}
      >
        <img
          src={blobUrl}
          alt={title}
          className="max-w-full max-h-full object-contain select-none"
        />
      </div>
    );
  }

  const pdfSrc = `${blobUrl}#toolbar=1&view=FitH`;

  return (
    <div
      className={`w-full h-full overflow-hidden bg-black flex items-center justify-center ${className}`}
    >
      <iframe
        src={pdfSrc}
        className="w-full h-full border-0 bg-black"
        title={title}
      />
    </div>
  );
}

export default DocumentViewer;

