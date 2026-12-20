import { useEffect, type FocusEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalSheetProps {
  title: string;
  titleId: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: ReactNode;
}

/**
 * Smoothly scrolls focused inputs/textareas into view inside the single modal scroll container
 * after the mobile on-screen keyboard finishes opening.
 */
export function scrollFieldIntoView(
  e: FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
) {
  const target = e.currentTarget;
  window.setTimeout(() => {
    try {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {
      target.scrollIntoView();
    }
  }, 250);
}

/**
 * Full-screen mobile dialog (`fixed inset-0 z-50 bg-[#0A0B0E] flex flex-col`) with a compact
 * pinned 52px header and a single scrollable body container (no fixed bottom footer).
 * On desktop (`sm:`), renders cleanly centered over a frosted backdrop.
 * Portaled to document.body so ancestor transforms never clip its viewport bounds.
 */
export function ModalSheet({
  title,
  titleId,
  onClose,
  maxWidthClass = 'sm:max-w-lg',
  children,
}: ModalSheetProps) {
  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-[#0A0B0E] sm:bg-black/72 sm:backdrop-blur-md flex flex-col sm:items-center sm:justify-center sm:p-6 sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        className={`w-full h-full sm:h-auto ${maxWidthClass} sm:max-h-[88dvh] bg-[#0A0B0E] sm:bg-[#111318] sm:border sm:border-white/10 sm:rounded-2xl sm:shadow-[0_24px_70px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden sheet-panel`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact pinned header (~52px) */}
        <header className="shrink-0 bg-[#0A0B0E] sm:bg-[#111318] border-b border-white/[0.08] pt-safe">
          <div className="h-[52px] px-4 sm:px-6 flex items-center justify-between gap-3">
            <h2
              id={titleId}
              className="font-display text-xl sm:text-2xl font-semibold text-[#F4F6F9] tracking-tight leading-none truncate"
            >
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#A6B0BF] hover:text-[#F4F6F9] hover:bg-white/[0.05] transition-colors cursor-pointer -mr-2 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Single scrollable container for all fields AND action buttons */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain modal-scroll-area px-4 sm:px-6 pt-5 pb-8 sm:pb-6 pb-safe">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
