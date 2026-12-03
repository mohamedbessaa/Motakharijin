'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, ClipboardCheck, MessageSquarePlus, MessageSquareText, Trash2 } from 'lucide-react';
import { Student } from '@/lib/types';
import { useLanguage } from '@/lib/i18n';

interface StudentContextMenuProps {
  x: number;
  y: number;
  student: Student;
  hasComment: boolean;
  onAddOrEdit: (student: Student) => void;
  onDelete: (student: Student) => void;
  onTransfer?: (student: Student) => void;
  onShowValidationDetails?: (student: Student) => void;
  onClose: () => void;
}

export function StudentContextMenu({
  x,
  y,
  student,
  hasComment,
  onAddOrEdit,
  onDelete,
  onTransfer,
  onShowValidationDetails,
  onClose,
}: StudentContextMenuProps) {
  const { dir, isRtl, t } = useLanguage();
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: y, left: x });

  useEffect(() => {
    // Viewport boundary clamping to ensure the menu never overflows off-screen
    const menuWidth = 240;
    const baseHeight = hasComment ? 150 : 105;
    const menuHeight = baseHeight + (onTransfer ? 46 : 0) + (onShowValidationDetails ? 46 : 0);

    let clampedX = x;
    let clampedY = y;

    if (typeof window !== 'undefined') {
      if (x + menuWidth > window.innerWidth - 12) {
        clampedX = Math.max(12, window.innerWidth - menuWidth - 12);
      }
      if (y + menuHeight > window.innerHeight - 12) {
        clampedY = Math.max(12, window.innerHeight - menuHeight - 12);
      }
    }

    setPosition({ top: clampedY, left: clampedX });
  }, [x, y, hasComment, onTransfer, onShowValidationDetails]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const studentDisplayName = isRtl
    ? `${student.lastNameAr || student.lastNameFr} ${student.firstNameAr || student.firstNameFr}`
    : `${student.lastNameFr} ${student.firstNameFr}`;

  return (
    <div
      ref={menuRef}
      dir={dir}
      style={{
        top: `${position.top}px`,
        left: `${position.left}px`,
      }}
      className="fixed z-50 w-56 p-1.5 backdrop-blur-xl bg-white/95 dark:bg-black/95 border border-slate-200 dark:border-zinc-800 shadow-2xl rounded-2xl animate-scaleUp text-xs select-none text-start"
    >
      {/* Student Context Header */}
      <div className="px-2.5 py-1.5 mb-1 border-b border-slate-100 dark:border-zinc-800/80">
        <p className="font-semibold text-slate-900 dark:text-white truncate">
          {studentDisplayName}
        </p>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
          {student.matricule}
        </p>
      </div>

      <div className="space-y-0.5">
        {onShowValidationDetails && (
          <>
            <button
              type="button"
              onClick={() => {
                onClose();
                onShowValidationDetails(student);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-800 dark:text-slate-100 hover:bg-[#34C759] hover:text-white dark:hover:bg-[#30D158] transition-colors text-start font-medium group"
            >
              <ClipboardCheck className="w-4 h-4 shrink-0 text-[#34C759] dark:text-[#30D158] group-hover:text-white" />
              <span className="flex-1">{isRtl ? 'تفاصيل التدقيق' : 'Détails de validation'}</span>
            </button>
            <div className="my-1 border-t border-slate-100 dark:border-slate-800/80" />
          </>
        )}
        {!hasComment ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onAddOrEdit(student);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-800 dark:text-slate-100 hover:bg-[#007AFF] hover:text-white dark:hover:bg-[#0A84FF] transition-colors text-start font-medium group"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF] group-hover:text-white" />
            <span className="flex-1">{t('addComment')}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddOrEdit(student);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-800 dark:text-slate-100 hover:bg-[#007AFF] hover:text-white dark:hover:bg-[#0A84FF] transition-colors text-start font-medium group"
            >
              <MessageSquareText className="w-4 h-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF] group-hover:text-white" />
              <span className="flex-1">{t('editComment')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onDelete(student);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[#FF3B30] dark:text-[#FF453A] hover:bg-[#FF3B30]/15 dark:hover:bg-[#FF453A]/20 transition-colors text-start font-medium group"
            >
              <Trash2 className="w-4 h-4 shrink-0 text-[#FF3B30] dark:text-[#FF453A]" />
              <span className="flex-1">{t('deleteComment')}</span>
            </button>
          </>
        )}

        {onTransfer && (
          <>
            <div className="my-1 border-t border-slate-100 dark:border-slate-800/80" />
            <button
              type="button"
              onClick={() => {
                onClose();
                onTransfer(student);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-purple-600 dark:text-purple-400 hover:bg-purple-600 hover:text-white dark:hover:bg-purple-600 dark:hover:text-white transition-colors text-start font-medium group"
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0 text-purple-600 dark:text-purple-400 group-hover:text-white transition-colors" />
              <span className="flex-1">
                {isRtl ? 'تحويل الطالب...' : "Transférer l'étudiant..."}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
