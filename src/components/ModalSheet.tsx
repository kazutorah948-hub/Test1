import { useEffect, type FocusEvent, type ReactNode } from 'react';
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
 * Full-screen mobile dialog (`fixed inset-0 z-50 bg-[#111214] flex flex-col`) with only a compact
 * pinned 52px header and a single scrollable body container (no fixed bottom footer).
 * On desktop (`sm:`), renders cleanly centered over a dark backdrop.
 */
export function ModalSheet({
  title,
  titleId,
  onClose,
  maxWidthClass = 'sm:max-w-lg',
  children,
}: ModalSheetProps) {
  // Lock background page scroll while modal is open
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

  // Close on Escape key
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111214] sm:bg-black/80 flex flex-col sm:items-center sm:justify-center sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        className={`w-full h-full sm:h-auto ${maxWidthClass} sm:max-h-[88dvh] bg-[#111214] sm:bg-[#181A1E] sm:border sm:border-[#292D34] sm:rounded-[4px] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact pinned header (~52px) */}
        <header className="shrink-0 bg-[#111214] sm:bg-[#181A1E] border-b border-[#292D34] pt-safe">
          <div className="h-[52px] px-4 sm:px-5 flex items-center justify-between gap-3">
            <h2
              id={titleId}
              className="font-display text-2xl font-semibold text-[#F5F6F7] leading-none truncate"
            >
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#9AA0AA] hover:text-[#F5F6F7] cursor-pointer -mr-2 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Single scrollable container for all fields AND action buttons */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain modal-scroll-area px-4 sm:px-5 pt-4 pb-8 pb-safe">
          {children}
        </div>
      </div>
    </div>
  );
}
