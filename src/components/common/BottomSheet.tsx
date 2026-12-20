import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  hideHeader?: boolean;
  maxHeightClass?: string;
  zIndexClass?: string;
  children: React.ReactNode;
}

/**
 * iOS-native feeling Bottom Sheet rendered via portal.
 * Does NOT toggle body overflow or alter root layout so top nav hairlines never flicker.
 */
export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerLeft,
  headerRight,
  hideHeader = false,
  maxHeightClass = 'max-h-[90dvh]',
  zIndexClass = 'z-50',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} flex flex-col justify-end`}
      role="dialog"
      aria-modal="true"
    >
      {/* Dimmed backdrop */}
      <div
        className="absolute inset-0 bg-black/40 dark:bg-black/65 backdrop-blur-[2px] animate-backdrop-in"
        onClick={onClose}
      />

      {/* Sheet Container */}
      <div
        className={`relative w-full max-w-[520px] mx-auto flex flex-col rounded-t-[26px] bg-[#F2F2F7] dark:bg-[#1C1C1E] shadow-sheet dark:ring-1 dark:ring-white/[0.08] overflow-hidden animate-sheet-up ${maxHeightClass}`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Indicator */}
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-9 h-[4px] rounded-full bg-black/15 dark:bg-white/20" />
        </div>

        {/* Optional Header */}
        {!hideHeader && (
          <div className="flex items-center justify-between px-4 pb-3 pt-1 shrink-0 border-b border-black/[0.06] dark:border-white/[0.08]">
            <div className="min-w-[44px] flex items-center">{headerLeft}</div>
            <div className="flex-1 text-center px-2">
              {title && (
                <h2 className="text-[16px] font-semibold text-[#1C1C1E] dark:text-[#F5F5F7] leading-tight">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-[11px] text-[#8E8E93] mt-0.5 leading-tight">{subtitle}</p>
              )}
            </div>
            <div className="min-w-[44px] flex items-center justify-end">
              {headerRight ?? (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭"
                  className="w-8 h-8 rounded-full bg-black/[0.06] dark:bg-white/[0.1] flex items-center justify-center text-[#636366] dark:text-[#AEAEB2] active:scale-[0.93] transition-transform"
                >
                  <X size={16} strokeWidth={2.2} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Sheet Body */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
      </div>
    </div>,
    document.body
  );
};
