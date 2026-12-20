import React from 'react';
import { useApp } from '../../context/AppContext';

export const Toast: React.FC = () => {
  const { toast, dismissToast } = useApp();
  if (!toast) return null;

  return (
    <div
      className="fixed left-1/2 z-[80] max-w-[90vw] animate-toast-in"
      style={{ bottom: 'calc(76px + env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="flex items-center gap-3 px-4 py-2.5 rounded-full bg-[#1C1C1E]/92 dark:bg-[#2C2C2E]/96 text-white shadow-lg backdrop-blur-md border border-white/10">
        <span className="text-[13.5px] font-medium leading-snug">{toast.text}</span>
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            onClick={() => {
              toast.onAction?.();
              dismissToast();
            }}
            className="text-[13.5px] font-semibold text-[#64B5FF] active:opacity-70 pl-1"
          >
            {toast.actionLabel}
          </button>
        )}
      </div>
    </div>
  );
};
