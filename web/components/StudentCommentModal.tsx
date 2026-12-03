'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MessageSquareText, X, Loader2, Trash2 } from 'lucide-react';
import { Student } from '@/lib/types';
import { useLanguage } from '@/lib/i18n';

interface StudentCommentModalProps {
  isOpen: boolean;
  student: Student | null;
  initialContent?: string;
  onClose: () => void;
  onSave: (studentId: number, content: string) => Promise<void>;
  onDelete?: (studentId: number) => Promise<void>;
}

export function StudentCommentModal({
  isOpen,
  student,
  initialContent = '',
  onClose,
  onSave,
  onDelete,
}: StudentCommentModalProps) {
  const { dir, isRtl, t } = useLanguage();
  const [content, setContent] = useState(initialContent);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setContent(initialContent || '');
  }, [initialContent, student]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  if (!isOpen || !student) return null;

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!content.trim()) return;

    setIsSaving(true);
    try {
      await onSave(student.id, content.trim());
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    setIsDeleting(true);
    try {
      await onDelete(student.id);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  const studentDisplayName = isRtl
    ? `${student.lastNameAr || student.lastNameFr} ${student.firstNameAr || student.firstNameFr}`
    : `${student.lastNameFr} ${student.firstNameFr}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-md transition-opacity animate-fadeIn"
        onClick={() => {
          if (!isSaving && !isDeleting) onClose();
        }}
      />

      {/* Cupertino Dialog Card */}
      <div
        dir={dir}
        className="relative z-10 w-full max-w-lg bg-white dark:bg-black rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4 animate-scaleUp text-start"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25 flex items-center justify-center shrink-0">
              <MessageSquareText className="w-5 h-5 stroke-[2]" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-tight">
                {t('commentNoteTitle')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {studentDisplayName} •{' '}
                <span className="font-mono">{student.matricule}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving || isDeleting}
            title={t('close')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('commentNoteLabel')}
            </label>
            <textarea
              ref={textareaRef}
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={t('commentNotePlaceholder')}
              disabled={isSaving || isDeleting}
              className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#007AFF] dark:focus:ring-[#0A84FF] transition-all resize-none text-start"
            />
            <div className="flex justify-between items-center text-[11px] text-slate-400 px-1">
              <span>{t('commentNotePrivacy')}</span>
              <span className="font-mono">{content.length}/3000</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-2">
            <div>
              {initialContent && onDelete ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isSaving || isDeleting}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#FF3B30] dark:text-[#FF453A] hover:bg-[#FF3B30]/10 transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{t('delete')}</span>
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving || isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                {t('cancel')}
              </button>

              <button
                type="submit"
                disabled={isSaving || isDeleting || !content.trim()}
                className="px-5 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] text-white text-xs font-semibold shadow-sm transition-all active:scale-[0.98] flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('commentSaving')}</span>
                  </>
                ) : (
                  <span>{t('save')}</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
